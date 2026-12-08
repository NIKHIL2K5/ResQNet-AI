import { z } from 'zod';
import { SupplyCategory } from '@prisma/client';

export const upsertInventorySchema = z.object({
  warehouseId: z.string().uuid(),
  sku: z.string().min(2).max(50),
  name: z.string().min(2).max(150),
  category: z.nativeEnum(SupplyCategory),
  unit: z.string().min(1).max(30),
  unitWeightKg: z.number().positive(),
  quantityOnHand: z.number().int().min(0, 'Stock quantity cannot be negative'),
  minThreshold: z.number().int().min(0).optional().default(50),
  expiresAt: z.string().datetime().optional().nullable(),
  batchNumber: z.string().max(60).optional(),
});

export const adjustStockSchema = z.object({
  delta: z.number().int(),
  reason: z.string().min(3).max(255),
});
