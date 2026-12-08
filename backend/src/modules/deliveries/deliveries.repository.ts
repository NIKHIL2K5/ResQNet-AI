import { DeliveryStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';

export const deliveriesRepository = {
  async findAll(status?: DeliveryStatus) {
    return prisma.delivery.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        reliefOrder: {
          include: {
            incident: { select: { id: true, code: true, title: true, isSimulated: true } },
            warehouse: { select: { id: true, name: true, latitude: true, longitude: true } },
            affectedZone: { select: { id: true, name: true, latitude: true, longitude: true } },
            items: true,
          },
        },
        vehicle: true,
        driver: true,
        events: { orderBy: { recordedAt: 'desc' }, take: 10 },
      },
    });
  },

  async findById(id: string) {
    return prisma.delivery.findUnique({
      where: { id },
      include: {
        reliefOrder: {
          include: {
            incident: true,
            warehouse: true,
            affectedZone: true,
            items: true,
          },
        },
        vehicle: true,
        driver: true,
        events: { orderBy: { recordedAt: 'desc' } },
      },
    });
  },
};
