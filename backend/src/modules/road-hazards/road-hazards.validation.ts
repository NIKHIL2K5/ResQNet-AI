import { z } from 'zod';
import { RoadHazardStatus, SeverityLevel } from '@prisma/client';

export const createRoadHazardSchema = z.object({
  code: z.string().min(2).max(60),
  name: z.string().min(2).max(160),
  hazardStatus: z.nativeEnum(RoadHazardStatus),
  severity: z.nativeEnum(SeverityLevel),
  startLatitude: z.number().min(-90).max(90),
  startLongitude: z.number().min(-180).max(180),
  endLatitude: z.number().min(-90).max(90),
  endLongitude: z.number().min(-180).max(180),
  source: z.string().min(2).max(80),
  verificationStatus: z.string().max(60).optional(),
  expiresInHours: z.number().positive().max(168).optional().default(12),
  notes: z.string().max(500).optional(),
  isSimulated: z.boolean().optional().default(false),
});

export const updateRoadHazardStatusSchema = z.object({
  hazardStatus: z.nativeEnum(RoadHazardStatus),
  severity: z.nativeEnum(SeverityLevel).optional(),
  verificationStatus: z.string().max(60).optional(),
});
