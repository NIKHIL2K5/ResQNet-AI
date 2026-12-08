import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';

export const routesRepository = {
  async findAll(reliefPlanId?: string) {
    return prisma.route.findMany({
      where: reliefPlanId ? { reliefPlanId } : undefined,
      include: {
        warehouse: { select: { id: true, name: true, latitude: true, longitude: true } },
        affectedZone: { select: { id: true, name: true, latitude: true, longitude: true } },
        vehicle: { select: { id: true, registrationNo: true, name: true, waterFordingCapable: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  },

  async create(data: Prisma.RouteCreateInput) {
    return prisma.route.create({
      data,
      include: {
        warehouse: true,
        affectedZone: true,
        vehicle: true,
      },
    });
  },
};
