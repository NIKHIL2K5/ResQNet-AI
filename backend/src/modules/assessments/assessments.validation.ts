import { z } from 'zod';

export const runAssessmentSchema = z.object({
  incidentId: z.string().uuid(),
  fetchLiveWeather: z.boolean().optional().default(true),
  planningPeriodDays: z.number().int().min(1).max(30).optional().default(3),
});
