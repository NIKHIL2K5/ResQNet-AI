import {
  ApprovalStatus,
  DeliveryStatus,
  IncidentStatus,
  OrderStatus,
  Prisma,
  ReliefPlanStatus,
  VehicleStatus,
  WorkflowState,
} from '@prisma/client';
import { SOCKET_EVENTS } from '@resqnet/shared-contracts';
import { ConflictError, NotFoundError, ValidationError } from '../../common/errors';
import { prisma } from '../../config/prisma';
import { emitPersistedEvent } from '../../realtime/socket';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { inventoryRepository } from '../inventory/inventory.repository';
import { approvalsRepository } from './approvals.repository';
import { DecideApprovalInput } from './approvals.types';

interface AllocatedResourceJson {
  zoneId: string;
  zoneName: string;
  warehouseId: string;
  warehouseName: string;
  inventoryItemId: string;
  sku: string;
  itemName: string;
  category: string;
  quantity: number;
  unit: string;
  weightKg: number;
}

interface VehicleAssignmentJson {
  vehicleId: string;
  registrationNo: string;
  driverId: string | null;
  warehouseId: string;
  zoneId: string;
  zoneName: string;
  assignedWeightKg: number;
  maxWeightKg: number;
}

export const approvalsService = {
  async list(status?: ApprovalStatus) {
    return approvalsRepository.findAll(status);
  },

  async getById(id: string) {
    const approval = await approvalsRepository.findById(id);
    if (!approval) throw new NotFoundError('Approval');
    return approval;
  },

  async decide(
    approvalId: string,
    input: DecideApprovalInput,
    actor: { userId: string; role: string; correlationId?: string; autonomous?: boolean }
  ) {
    const existing = await approvalsRepository.findById(approvalId);
    if (!existing) throw new NotFoundError('Approval');

    if (input.idempotencyKey && existing.idempotencyKey === input.idempotencyKey && existing.status !== ApprovalStatus.PENDING) {
      return existing;
    }

    const now = new Date();
    if (existing.status !== ApprovalStatus.PENDING) {
      throw new ConflictError(`Approval already processed with status ${existing.status}`);
    }
    if (existing.expiresAt <= now || existing.reliefPlan.expiresAt <= now) {
      await prisma.approval.update({ where: { id: approvalId }, data: { status: ApprovalStatus.EXPIRED } });
      await prisma.reliefPlan.update({ where: { id: existing.reliefPlanId }, data: { status: ReliefPlanStatus.EXPIRED } });
      throw new ConflictError('Stale plan approval rejected: this relief plan has expired. Generate a fresh plan.');
    }
    if (existing.reliefPlan.incidentId !== existing.incidentId) {
      throw new ValidationError('Plan-incident mismatch detected; approval rejected.');
    }
    if (existing.reliefPlan.status !== ReliefPlanStatus.PENDING_APPROVAL) {
      throw new ConflictError(`Relief plan is in ${existing.reliefPlan.status} state and cannot be approved.`);
    }

    // Handle Reject or Modification Request
    if (input.decision === 'REJECT' || input.decision === 'REQUEST_MODIFICATION') {
      const targetApprovalStatus =
        input.decision === 'REJECT' ? ApprovalStatus.REJECTED : ApprovalStatus.MODIFICATION_REQUESTED;
      const targetPlanStatus =
        input.decision === 'REJECT' ? ReliefPlanStatus.REJECTED : ReliefPlanStatus.MODIFICATION_REQUESTED;

      const updated = await prisma.$transaction(async (tx) => {
        const claimed = await tx.approval.updateMany({
          where: { id: approvalId, status: ApprovalStatus.PENDING },
          data: {
            status: targetApprovalStatus,
            reviewerId: actor.userId,
            decisionNotes: input.notes,
            decidedAt: now,
            idempotencyKey: input.idempotencyKey,
          },
        });
        if (claimed.count === 0) {
          throw new ConflictError('Concurrent approval transition detected');
        }

        await tx.reliefPlan.update({
          where: { id: existing.reliefPlanId },
          data: { status: targetPlanStatus },
        });

        if (existing.reliefPlan.workflowId) {
          await tx.agentWorkflow.update({
            where: { id: existing.reliefPlan.workflowId },
            data: {
              currentState:
                input.decision === 'REJECT' ? WorkflowState.REJECTED : WorkflowState.REPLANNING_REQUIRED,
            },
          });
        }

        return tx.approval.findUnique({ where: { id: approvalId }, include: { reliefPlan: true, incident: true } });
      }, { maxWait: 10_000, timeout: 30_000 });

      await auditLogsService.record({
        actorId: actor.userId,
        actorRole: actor.role,
        action: `RELIEF_PLAN_${input.decision}`,
        resourceType: 'Approval',
        resourceId: approvalId,
        correlationId: actor.correlationId,
        afterState: { status: targetApprovalStatus, notes: input.notes },
      });

      emitPersistedEvent(SOCKET_EVENTS.APPROVAL_COMPLETED, updated, {
        incidentId: existing.incidentId,
        correlationId: actor.correlationId,
        isSimulated: existing.incident.isSimulated,
      });

      return updated;
    }

    // Handle APPROVE: Atomic transaction for Approval + Inventory Reservation + Order Creation + Delivery Assignment
    const allocations = (existing.reliefPlan.allocatedResources as unknown as AllocatedResourceJson[]) ?? [];
    const vehicleAssignments = (existing.reliefPlan.vehicleAssignments as unknown as VehicleAssignmentJson[]) ?? [];
    if (allocations.length === 0) {
      throw new ConflictError('Cannot approve a relief plan with zero allocated resources.');
    }

    const txResult = await prisma.$transaction(async (tx) => {
      // 1. Atomically claim PENDING approval to prevent concurrent double-approval
      const claimed = await tx.approval.updateMany({
        where: { id: approvalId, status: ApprovalStatus.PENDING },
        data: {
          status: ApprovalStatus.APPROVED,
          reviewerId: actor.userId,
          decisionNotes: input.notes,
          decidedAt: now,
          idempotencyKey: input.idempotencyKey,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictError('Concurrent approval detected; this plan was already processed.');
      }

      // 2. Reserve inventory transactionally (prevents overselling & rejects expired/unavailable stock)
      const reservationItems = allocations.map((a) => ({
        inventoryItemId: a.inventoryItemId,
        quantity: a.quantity,
      }));
      await inventoryRepository.reserveBatchTransactional(tx, {
        reliefPlanId: existing.reliefPlanId,
        items: reservationItems,
        idempotencyPrefix: `res-${existing.reliefPlanId}`,
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      });

      // 3. Group allocations by warehouseId + zoneId to create ReliefOrders & Deliveries
      const groups = new Map<string, AllocatedResourceJson[]>();
      for (const a of allocations) {
        const key = `${a.warehouseId}::${a.zoneId}`;
        const list = groups.get(key) ?? [];
        list.push(a);
        groups.set(key, list);
      }

      const createdOrders = [];
      const createdDeliveries = [];
      let idx = 0;

      for (const [groupKey, groupItems] of groups.entries()) {
        idx++;
        const [warehouseId, zoneId] = groupKey.split('::');
        const orderIdemKey = `order-${existing.reliefPlanId}-${warehouseId}-${zoneId}`;
        const existingOrder = await tx.reliefOrder.findUnique({ where: { idempotencyKey: orderIdemKey } });
        if (existingOrder) {
          createdOrders.push(existingOrder);
          continue;
        }

        const totalWeightKg = Number(groupItems.reduce((s, item) => s + item.weightKg, 0).toFixed(2));
        const orderCode = `ORD-${existing.reliefPlan.code.slice(-6)}-${idx}`;

        const order = await tx.reliefOrder.create({
          data: {
            orderCode,
            incidentId: existing.incidentId,
            reliefPlanId: existing.reliefPlanId,
            warehouseId,
            affectedZoneId: zoneId,
            status: OrderStatus.APPROVED,
            totalWeightKg,
            idempotencyKey: orderIdemKey,
            items: {
              create: groupItems.map((gi) => ({
                inventoryItemId: gi.inventoryItemId,
                category: gi.category as Prisma.OrderItemCreateWithoutReliefOrderInput['category'],
                itemName: gi.itemName,
                quantity: gi.quantity,
                unit: gi.unit,
                weightKg: gi.weightKg,
              })),
            },
          },
          include: { items: true },
        });
        createdOrders.push(order);

        // Find assigned vehicle for this warehouse+zone (or any available vehicle with enough capacity)
        const plannedAssignment = vehicleAssignments.find(
          (v) => v.warehouseId === warehouseId && v.zoneId === zoneId
        );
        let vehicleId = plannedAssignment?.vehicleId;
        let driverId = plannedAssignment?.driverId ?? null;

        if (vehicleId) {
          const vehClaim = await tx.vehicle.updateMany({
            where: { id: vehicleId, status: VehicleStatus.AVAILABLE },
            data: { status: VehicleStatus.ASSIGNED },
          });
          if (vehClaim.count === 0) {
            vehicleId = undefined;
          }
        }

        if (!vehicleId) {
          const fallbackVehicle = await tx.vehicle.findFirst({
            where: { status: VehicleStatus.AVAILABLE, maxWeightKg: { gte: totalWeightKg } },
            orderBy: { maxWeightKg: 'asc' },
          });
          if (!fallbackVehicle) {
            throw new ConflictError(
              `No available vehicle with >= ${totalWeightKg} kg capacity for ${groupItems[0].zoneName}`
            );
          }
          await tx.vehicle.update({
            where: { id: fallbackVehicle.id },
            data: { status: VehicleStatus.ASSIGNED },
          });
          vehicleId = fallbackVehicle.id;
          driverId = fallbackVehicle.assignedDriverId;
        }

        const warehouse = await tx.warehouse.findUnique({ where: { id: warehouseId } });
        const deliveryIdemKey = `del-${order.id}`;
        const delivery = await tx.delivery.create({
          data: {
            trackingCode: `TRK-${orderCode}`,
            reliefOrderId: order.id,
            vehicleId,
            driverId,
            status: DeliveryStatus.PENDING_DISPATCH,
            currentLatitude: warehouse?.latitude,
            currentLongitude: warehouse?.longitude,
            etaMinutes: 35,
            idempotencyKey: deliveryIdemKey,
            events: {
              create: {
                status: DeliveryStatus.PENDING_DISPATCH,
                latitude: warehouse?.latitude,
                longitude: warehouse?.longitude,
                notes: `Order ${orderCode} approved by coordinator; stock reserved and vehicle assigned.`,
              },
            },
          },
        });
        createdDeliveries.push(delivery);
      }

      await tx.reliefPlan.update({
        where: { id: existing.reliefPlanId },
        data: { status: ReliefPlanStatus.APPROVED },
      });

      await tx.incident.update({
        where: { id: existing.incidentId },
        data: { status: IncidentStatus.ACTIVE_RESPONSE },
      });

      if (existing.reliefPlan.workflowId) {
        await tx.agentWorkflow.update({
          where: { id: existing.reliefPlan.workflowId },
          data: { currentState: WorkflowState.DELIVERY_CREATED },
        });
      }

      return {
        approval: await tx.approval.findUnique({ where: { id: approvalId }, include: { reliefPlan: true } }),
        orders: createdOrders,
        deliveries: createdDeliveries,
      };
    }, {
      // Approval may reserve many inventory batches and create grouped orders
      // and deliveries. Prisma's 5s default can close this interactive
      // transaction while reserveBatchTransactional is still processing items.
      maxWait: 10_000,
      timeout: 30_000,
    });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: actor.autonomous ? 'RELIEF_PLAN_AUTONOMOUSLY_APPROVED_AND_RESERVED' : 'RELIEF_PLAN_APPROVED_AND_RESERVED',
      resourceType: 'Approval',
      resourceId: approvalId,
      correlationId: actor.correlationId,
      afterState: {
        reliefPlanId: existing.reliefPlanId,
        ordersCreated: txResult.orders.length,
        deliveriesCreated: txResult.deliveries.length,
        executionMode: actor.autonomous ? 'BOUNDED_AUTONOMY' : 'HUMAN_APPROVAL',
      },
    });

    emitPersistedEvent(SOCKET_EVENTS.APPROVAL_COMPLETED, txResult.approval, {
      incidentId: existing.incidentId,
      correlationId: actor.correlationId,
      isSimulated: existing.incident.isSimulated,
    });
    emitPersistedEvent(SOCKET_EVENTS.INVENTORY_UPDATED, { reliefPlanId: existing.reliefPlanId }, {
      incidentId: existing.incidentId,
      correlationId: actor.correlationId,
    });
    for (const del of txResult.deliveries) {
      emitPersistedEvent(SOCKET_EVENTS.DELIVERY_CREATED, del, {
        incidentId: existing.incidentId,
        correlationId: actor.correlationId,
        isSimulated: existing.incident.isSimulated,
      });
    }

    return txResult;
  },
};
