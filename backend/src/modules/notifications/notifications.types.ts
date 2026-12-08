import { NotificationChannel, SeverityLevel } from '@prisma/client';

export interface CreateNotificationInput {
  recipientId?: string | null;
  incidentId?: string | null;
  channel?: NotificationChannel;
  title: string;
  message: string;
  severity?: SeverityLevel;
  isDraft?: boolean;
  metadata?: Record<string, unknown>;
}
