import {
  DeliveryStatus,
  OrderStatus,
  ReservationStatus,
  VehicleStatus,
  WorkflowState,
} from '@prisma/client';
import { SOCKET_EVENTS } from '@resqnet/shared-contracts';
import { ConflictError, NotFoundError } from '../../common/errors';
import { prisma } from '../../config/prisma';
import { emitPersistedEvent } from '../../realtime/socket';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { deliveriesRepository } from './deliveries.repository';
import { UpdateDeliveryStatusInput } from './deliveries.types';

export const deliveriesService = {
  async list(status?: DeliveryStatus) {
    return deliveriesRepository.findAll(status);
  },

  async getById(id: string) {
    const del = await deliveriesRepository.findById(id);
    if (!del) throw new NotFoundError('Delivery');
    return del;
  },

  async updateStatus(
    id: string,
    input: UpdateDeliveryStatusInput,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const existing = await deliveriesRepository.findById(id);
    if (!existing) throw new NotFoundError('Delivery');

    if (existing.status === DeliveryStatus.DELIVERED || existing.status === DeliveryStatus.CANCELLED) {
      throw new ConflictError(`Delivery is already in terminal state ${existing.status}`);
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const del = await tx.delivery.update({
        where: { id },
        data: {
          status: input.status,
          ...(input.latitude !== undefined ? { currentLatitude: input.latitude } : {}),
          ...(input.longitude !== undefined ? { currentLongitude: input.longitude } : {}),
          ...(input.etaMinutes !== undefined ? { etaMinutes: input.etaMinutes } : {}),
          ...(input.proofImageUrl ? { proofImageUrl: input.proofImageUrl } : {}),
          ...(input.proofImagePublicId ? { proofImagePublicId: input.proofImagePublicId } : {}),
          ...(input.status === DeliveryStatus.DISPATCHED && !existing.dispatchedAt ? { dispatchedAt: now } : {}),
          ...(input.status === DeliveryStatus.DELIVERED ? { deliveredAt: now, etaMinutes: 0 } : {}),
        },
        include: { vehicle: true, reliefOrder: true },
      });

      await tx.deliveryEvent.create({
        data: {
          deliveryId: id,
          status: input.status,
          latitude: input.latitude ?? del.currentLatitude,
          longitude: input.longitude ?? del.currentLongitude,
          notes: input.notes ?? `Status updated to ${input.status}`,
        },
      });

      if (input.status === DeliveryStatus.DISPATCHED || input.status === DeliveryStatus.IN_TRANSIT) {
        await tx.vehicle.update({
          where: { id: existing.vehicleId },
          data: {
            status: VehicleStatus.IN_TRANSIT,
            ...(input.latitude !== undefined ? { currentLatitude: input.latitude } : {}),
            ...(input.longitude !== undefined ? { currentLongitude: input.longitude } : {}),
            lastGpsUpdateAt: now,
          },
        });
        await tx.reliefOrder.update({
          where: { id: existing.reliefOrderId },
          data: { status: OrderStatus.IN_TRANSIT },
        });
      }

      if (input.status === DeliveryStatus.DELIVERED) {
        await tx.vehicle.update({
          where: { id: existing.vehicleId },
          data: {
            status: VehicleStatus.AVAILABLE,
            ...(input.latitude !== undefined ? { currentLatitude: input.latitude } : {}),
            ...(input.longitude !== undefined ? { currentLongitude: input.longitude } : {}),
            lastGpsUpdateAt: now,
          },
        });
        await tx.reliefOrder.update({
          where: { id: existing.reliefOrderId },
          data: { status: OrderStatus.FULFILLED },
        });

        // Commit reserved inventory upon authorized delivery completion
        for (const item of existing.reliefOrder.items) {
          const reservation = await tx.inventoryReservation.findFirst({
            where: {
              reliefPlanId: existing.reliefOrder.reliefPlanId,
              inventoryItemId: item.inventoryItemId,
              status: ReservationStatus.RESERVED,
            },
          });
          if (reservation) {
            await tx.inventoryReservation.update({
              where: { id: reservation.id },
              data: { status: ReservationStatus.COMMITTED, committedAt: now },
            });
            await tx.inventoryItem.update({
              where: { id: item.inventoryItemId },
              data: {
                quantityOnHand: { decrement: item.quantity },
                quantityReserved: { decrement: item.quantity },
              },
            });
          }
        }

        // Update workflow state if all orders for this plan are fulfilled
        const pendingOrders = await tx.reliefOrder.count({
          where: {
            reliefPlanId: existing.reliefOrder.reliefPlanId,
            status: { notIn: [OrderStatus.FULFILLED, OrderStatus.CANCELLED] },
          },
        });
        const plan = await tx.reliefPlan.findUnique({ where: { id: existing.reliefOrder.reliefPlanId } });
        if (pendingOrders === 0 && plan?.workflowId) {
          await tx.agentWorkflow.update({
            where: { id: plan.workflowId },
            data: { currentState: WorkflowState.DELIVERED },
          });
        }
      }

      return del;
    }, { maxWait: 10_000, timeout: 30_000 });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: `DELIVERY_${input.status}`,
      resourceType: 'Delivery',
      resourceId: id,
      correlationId: actor.correlationId,
      beforeState: { status: existing.status },
      afterState: { status: input.status },
    });

    const eventName =
      input.status === DeliveryStatus.DELIVERED
        ? SOCKET_EVENTS.DELIVERY_COMPLETED
        : SOCKET_EVENTS.DELIVERY_UPDATED;

    emitPersistedEvent(eventName, updated, {
      incidentId: existing.reliefOrder.incidentId,
      correlationId: actor.correlationId,
      isSimulated: existing.reliefOrder.incident.isSimulated,
    });

    return deliveriesRepository.findById(id);
  },
};
