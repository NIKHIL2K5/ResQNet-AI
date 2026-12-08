import { SOCKET_EVENTS } from '@resqnet/shared-contracts';
import { emitPersistedEvent } from '../../realtime/socket';
import { notificationsRepository } from './notifications.repository';
import { CreateNotificationInput } from './notifications.types';

export const notificationsService = {
  async createAndPublish(input: CreateNotificationInput, correlationId?: string) {
    const notification = await notificationsRepository.create(input);
    emitPersistedEvent(SOCKET_EVENTS.NOTIFICATION_CREATED, notification, {
      incidentId: input.incidentId ?? undefined,
      correlationId,
    });
    return notification;
  },

  async listForUser(userId: string, skip: number, take: number) {
    return notificationsRepository.findForUser(userId, skip, take);
  },

  async markRead(id: string, userId: string) {
    return notificationsRepository.markRead(id, userId);
  },
};
