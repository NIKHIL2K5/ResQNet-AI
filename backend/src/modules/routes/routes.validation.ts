import { z } from 'zod';

export const planRouteSchema = z.object({
  warehouseId: z.string().uuid(),
  affectedZoneId: z.string().uuid(),
  vehicleId: z.string().uuid().optional(),
  reliefPlanId: z.string().uuid().optional(),
});

export const geocodeQuerySchema = z.object({
  q: z.string().min(2).max(160),
});
