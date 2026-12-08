import { SupplyCategory } from '@prisma/client';
import { SOCKET_EVENTS } from '@resqnet/shared-contracts';
import { ConflictError, NotFoundError } from '../../common/errors';
import { prisma } from '../../config/prisma';
import { emitPersistedEvent } from '../../realtime/socket';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { inventoryRepository } from './inventory.repository';
import { UpsertInventoryInput } from './inventory.types';

export const inventoryService = {
  async list(filter?: { warehouseId?: string; category?: SupplyCategory }) {
    const items = await inventoryRepository.findAll(filter);
    return items.map((item) => ({
      ...item,
      availableQuantity: Math.max(0, item.quantityOnHand - item.quantityReserved),
      isLowStock: item.quantityOnHand - item.quantityReserved <= item.minThreshold,
    }));
  },

  async create(input: UpsertInventoryInput, actor: { userId: string; role: string; correlationId?: string }) {
    const warehouse = await prisma.warehouse.findUnique({ where: { id: input.warehouseId } });
    if (!warehouse) throw new NotFoundError('Warehouse');

    const created = await inventoryRepository.create(input);
    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'INVENTORY_CREATED',
      resourceType: 'InventoryItem',
      resourceId: created.id,
      correlationId: actor.correlationId,
      afterState: created,
    });
    emitPersistedEvent(SOCKET_EVENTS.INVENTORY_UPDATED, created, { correlationId: actor.correlationId });
    return created;
  },

  async adjustStock(
    id: string,
    delta: number,
    reason: string,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const existing = await inventoryRepository.findById(id);
    if (!existing) throw new NotFoundError('InventoryItem');

    const nextOnHand = existing.quantityOnHand + delta;
    if (nextOnHand < 0) {
      throw new ConflictError('Resulting stock quantity cannot be negative');
    }
    if (nextOnHand < existing.quantityReserved) {
      throw new ConflictError('Cannot reduce stock below currently reserved quantity');
    }

    const updated = await prisma.inventoryItem.update({
      where: { id },
      data: { quantityOnHand: nextOnHand, version: { increment: 1 } },
    });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'INVENTORY_ADJUSTED',
      resourceType: 'InventoryItem',
      resourceId: id,
      correlationId: actor.correlationId,
      beforeState: { quantityOnHand: existing.quantityOnHand },
      afterState: { quantityOnHand: updated.quantityOnHand, reason },
    });
    emitPersistedEvent(SOCKET_EVENTS.INVENTORY_UPDATED, updated, { correlationId: actor.correlationId });
    return updated;
  },

  async releaseExpired() {
    return inventoryRepository.releaseExpiredReservations();
  },
};
