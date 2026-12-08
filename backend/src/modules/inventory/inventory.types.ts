import { SupplyCategory } from '@prisma/client';

export interface UpsertInventoryInput {
  warehouseId: string;
  sku: string;
  name: string;
  category: SupplyCategory;
  unit: string;
  unitWeightKg: number;
  quantityOnHand: number;
  minThreshold?: number;
  expiresAt?: string | null;
  batchNumber?: string;
}

export interface ReserveStockItemInput {
  inventoryItemId: string;
  quantity: number;
}
