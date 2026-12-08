import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { CreateNotificationInput } from './notifications.types';

export const notificationsRepository = {
  async create(input: CreateNotificationInput) {
    return prisma.notification.create({
      data: {
        recipientId: input.recipientId ?? null,
        incidentId: input.incidentId ?? null,
        channel: input.channel ?? 'IN_APP',
        title: input.title,
        message: input.message,
        severity: input.severity ?? 'MODERATE',
        isDraft: input.isDraft ?? false,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  },

  async findForUser(userId: string, skip: number, take: number) {
    const where: Prisma.NotificationWhereInput = {
      OR: [{ recipientId: userId }, { recipientId: null }],
    };
    const [items, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { ...where, isRead: false } }),
    ]);
    return { items, total, unreadCount };
  },

  async markRead(id: string, userId: string) {
    return prisma.notification.updateMany({
      where: { id, OR: [{ recipientId: userId }, { recipientId: null }] },
      data: { isRead: true },
    });
  },
};
