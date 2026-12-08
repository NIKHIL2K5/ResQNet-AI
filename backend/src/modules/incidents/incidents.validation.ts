import { z } from 'zod';
import { DataSourceType, IncidentStatus, SeverityLevel } from '@prisma/client';

export const createIncidentSchema = z.object({
  title: z.string().min(4).max(200),
  description: z.string().min(8).max(4000),
  disasterType: z.string().min(2).max(80),
  severity: z.nativeEnum(SeverityLevel).default(SeverityLevel.MODERATE),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  totalAffectedPopulation: z.number().int().min(0, 'Affected population cannot be negative'),
  dataSource: z.nativeEnum(DataSourceType).optional(),
  isSimulated: z.boolean().optional(),
  idempotencyKey: z.string().min(8).max(128).optional(),
  evidenceImageUrl: z.string().url().optional(),
  evidenceImagePublicId: z.string().max(255).optional(),
  zones: z
    .array(
      z.object({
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
      })
    )
    .optional(),
});

export const updateIncidentStatusSchema = z.object({
  status: z.nativeEnum(IncidentStatus),
  severity: z.nativeEnum(SeverityLevel).optional(),
});

export const listIncidentsQuerySchema = z.object({
  status: z.nativeEnum(IncidentStatus).optional(),
  severity: z.nativeEnum(SeverityLevel).optional(),
  isSimulated: z.enum(['true', 'false']).optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});
