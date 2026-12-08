import { DeliveryStatus, OrderStatus, ReservationStatus, VehicleStatus } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../common/errors';
import { prisma } from '../../config/prisma';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { reliefOrdersRepository } from './relief-orders.repository';

export const reliefOrdersService = {
  async list(incidentId?: string) {
    return reliefOrdersRepository.findAll(incidentId);
  },

  async getById(id: string) {
    const order = await reliefOrdersRepository.findById(id);
    if (!order) throw new NotFoundError('ReliefOrder');
    return order;
  },

  async cancel(id: string, reason: string, actor: { userId: string; role: string; correlationId?: string }) {
    const order = await reliefOrdersRepository.findById(id);
    if (!order) throw new NotFoundError('ReliefOrder');
    if (order.status === OrderStatus.FULFILLED || order.status === OrderStatus.CANCELLED) {
      throw new ConflictError(`Order in ${order.status} state cannot be cancelled`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.reliefOrder.update({
        where: { id },
        data: { status: OrderStatus.CANCELLED },
      });

      // Release reservations tied to this order's reliefPlan & items
      const reservations = await tx.inventoryReservation.findMany({
        where: {
          reliefPlanId: order.reliefPlanId,
          status: ReservationStatus.RESERVED,
          inventoryItemId: { in: order.items.map((i) => i.inventoryItemId) },
        },
      });
      for (const r of reservations) {
        await tx.inventoryReservation.update({
          where: { id: r.id },
          data: { status: ReservationStatus.RELEASED, releasedAt: new Date() },
        });
        await tx.inventoryItem.update({
          where: { id: r.inventoryItemId },
          data: { quantityReserved: { decrement: r.quantity } },
        });
      }

      for (const del of order.deliveries) {
        await tx.delivery.update({
          where: { id: del.id },
          data: { status: DeliveryStatus.CANCELLED },
        });
        await tx.vehicle.update({
          where: { id: del.vehicleId },
          data: { status: VehicleStatus.AVAILABLE },
        });
      }

      return res;
    });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'RELIEF_ORDER_CANCELLED',
      resourceType: 'ReliefOrder',
      resourceId: id,
      correlationId: actor.correlationId,
      afterState: { status: OrderStatus.CANCELLED, reason },
    });
    return updated;
  },
};
