import { Prisma, ReservationStatus, SupplyCategory } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { ConflictError, NotFoundError, ValidationError } from '../../common/errors';
import { ReserveStockItemInput, UpsertInventoryInput } from './inventory.types';

export const inventoryRepository = {
  async findAll(filter?: { warehouseId?: string; category?: SupplyCategory; includeExpired?: boolean }) {
    const now = new Date();
    return prisma.inventoryItem.findMany({
      where: {
        ...(filter?.warehouseId ? { warehouseId: filter.warehouseId } : {}),
        ...(filter?.category ? { category: filter.category } : {}),
        ...(filter?.includeExpired === false
          ? {
              isExpired: false,
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            }
          : {}),
      },
      include: {
        warehouse: { select: { id: true, code: true, name: true, isAvailable: true, latitude: true, longitude: true } },
      },
      orderBy: [{ warehouseId: 'asc' }, { category: 'asc' }],
    });
  },

  async findById(id: string) {
    return prisma.inventoryItem.findUnique({
      where: { id },
      include: { warehouse: true },
    });
  },

  async create(input: UpsertInventoryInput) {
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    const isExpired = expiresAt ? expiresAt <= new Date() : false;
    return prisma.inventoryItem.create({
      data: {
        warehouseId: input.warehouseId,
        sku: input.sku,
        name: input.name,
        category: input.category,
        unit: input.unit,
        unitWeightKg: input.unitWeightKg,
        quantityOnHand: input.quantityOnHand,
        minThreshold: input.minThreshold ?? 50,
        expiresAt,
        batchNumber: input.batchNumber ?? 'DEFAULT',
        isExpired,
      },
    });
  },

  /**
   * Executes atomic conditional reservation inside a Prisma Serializable/ReadCommitted transaction.
   * Prevents concurrent overselling via optimistic version check + available stock guard.
   */
  async reserveBatchTransactional(
    tx: Prisma.TransactionClient,
    params: {
      reliefPlanId: string;
      items: ReserveStockItemInput[];
      idempotencyPrefix: string;
      expiresAt: Date;
    }
  ) {
    const now = new Date();
    const reservations = [];

    for (let i = 0; i < params.items.length; i++) {
      const reqItem = params.items[i];
      if (reqItem.quantity <= 0) {
        throw new ValidationError('Reservation quantity must be positive');
      }

      const idemKey = `${params.idempotencyPrefix}:${reqItem.inventoryItemId}:${i}`;
      const existingRes = await tx.inventoryReservation.findUnique({
        where: { idempotencyKey: idemKey },
      });
      if (existingRes) {
        reservations.push(existingRes);
        continue;
      }

      const item = await tx.inventoryItem.findUnique({
        where: { id: reqItem.inventoryItemId },
        include: { warehouse: true },
      });
      if (!item) throw new NotFoundError(`InventoryItem ${reqItem.inventoryItemId}`);
      if (!item.warehouse.isAvailable) {
        throw new ConflictError(`Warehouse ${item.warehouse.name} is currently unavailable`);
      }
      if (item.isExpired || (item.expiresAt && item.expiresAt <= now)) {
        throw new ConflictError(`Inventory batch ${item.sku} (${item.batchNumber}) is expired`);
      }

      const available = item.quantityOnHand - item.quantityReserved;
      if (available < reqItem.quantity) {
        throw new ConflictError(
          `Insufficient stock for ${item.name} (${item.sku}): requested ${reqItem.quantity}, available ${available}`
        );
      }

      // Optimistic concurrency check using version field
      const updated = await tx.inventoryItem.updateMany({
        where: {
          id: item.id,
          version: item.version,
          quantityOnHand: { gte: item.quantityReserved + reqItem.quantity },
        },
        data: {
          quantityReserved: { increment: reqItem.quantity },
          version: { increment: 1 },
        },
      });

      if (updated.count === 0) {
        throw new ConflictError(`Concurrent inventory modification detected for ${item.sku}; please retry`);
      }

      const reservation = await tx.inventoryReservation.create({
        data: {
          inventoryItemId: item.id,
          reliefPlanId: params.reliefPlanId,
          quantity: reqItem.quantity,
          status: ReservationStatus.RESERVED,
          idempotencyKey: idemKey,
          expiresAt: params.expiresAt,
        },
      });
      reservations.push(reservation);
    }

    return reservations;
  },

  async releaseExpiredReservations() {
    const now = new Date();
    return prisma.$transaction(async (tx) => {
      const expired = await tx.inventoryReservation.findMany({
        where: { status: ReservationStatus.RESERVED, expiresAt: { lte: now } },
      });
      for (const res of expired) {
        await tx.inventoryReservation.update({
          where: { id: res.id },
          data: { status: ReservationStatus.EXPIRED, releasedAt: now },
        });
        await tx.inventoryItem.update({
          where: { id: res.inventoryItemId },
          data: { quantityReserved: { decrement: res.quantity } },
        });
      }
      return expired.length;
    }, { maxWait: 10_000, timeout: 30_000 });
  },
};
