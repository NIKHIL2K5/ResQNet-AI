import { z } from 'zod';

export const generateReliefPlanSchema = z.object({
  incidentId: z.string().uuid(),
  planningPeriodDays: z.number().int().min(1).max(30).optional().default(3),
  preferredProvider: z.string().max(40).optional(),
  fallbackEnabled: z.boolean().optional().default(true),
  autonomyMode: z.enum(['HUMAN_IN_THE_LOOP', 'BOUNDED_AUTONOMY']).optional().default('HUMAN_IN_THE_LOOP'),
  idempotencyKey: z.string().min(8).max(128).optional(),
});
