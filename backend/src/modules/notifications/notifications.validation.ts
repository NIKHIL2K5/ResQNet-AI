import { z } from 'zod';
import { NotificationChannel, SeverityLevel } from '@prisma/client';

export const createNotificationSchema = z.object({
  recipientId: z.string().uuid().optional().nullable(),
  incidentId: z.string().uuid().optional().nullable(),
  channel: z.nativeEnum(NotificationChannel).optional(),
  title: z.string().min(2).max(200),
  message: z.string().min(2).max(2000),
  severity: z.nativeEnum(SeverityLevel).optional(),
  isDraft: z.boolean().optional(),
});
