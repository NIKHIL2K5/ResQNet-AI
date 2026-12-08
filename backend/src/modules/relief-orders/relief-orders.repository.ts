import { prisma } from '../../config/prisma';

export const reliefOrdersRepository = {
  async findAll(incidentId?: string) {
    return prisma.reliefOrder.findMany({
      where: incidentId ? { incidentId } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        incident: { select: { id: true, code: true, title: true, isSimulated: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        affectedZone: { select: { id: true, name: true, code: true } },
        items: true,
        deliveries: { include: { vehicle: true, driver: true } },
      },
    });
  },

  async findById(id: string) {
    return prisma.reliefOrder.findUnique({
      where: { id },
      include: {
        incident: true,
        warehouse: true,
        affectedZone: true,
        items: true,
        deliveries: { include: { vehicle: true, driver: true, events: { orderBy: { recordedAt: 'desc' } } } },
      },
    });
  },
};
