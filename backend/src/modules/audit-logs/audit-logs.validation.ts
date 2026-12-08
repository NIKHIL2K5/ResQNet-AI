import { z } from 'zod';

export const listAuditLogsQuerySchema = z.object({
  resourceType: z.string().optional(),
  action: z.string().optional(),
  actorId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});
