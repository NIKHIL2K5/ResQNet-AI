import { z } from 'zod';
import { SeverityLevel } from '@prisma/client';

export const createAffectedZoneSchema = z.object({
  incidentId: z.string().uuid(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(64),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusKm: z.number().positive().max(200).optional(),
  affectedPopulation: z.number().int().min(0),
  vulnerableCount: z.number().int().min(0).optional(),
  severity: z.nativeEnum(SeverityLevel).optional(),
  urgencyScore: z.number().min(0).max(1).optional(),
  accessVulnerability: z.number().min(0).max(1).optional(),
});
