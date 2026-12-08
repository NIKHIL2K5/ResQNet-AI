import { IncidentStatus, Prisma, SeverityLevel } from '@prisma/client';
import { prisma } from '../../config/prisma';

export const incidentsRepository = {
  async findMany(params: {
    status?: IncidentStatus;
    severity?: SeverityLevel;
    isSimulated?: boolean;
    search?: string;
    skip: number;
    take: number;
  }) {
    const where: Prisma.IncidentWhereInput = {
      deletedAt: null,
      ...(params.status ? { status: params.status } : {}),
      ...(params.severity ? { severity: params.severity } : {}),
      ...(params.isSimulated !== undefined ? { isSimulated: params.isSimulated } : {}),
      ...(params.search
        ? {
            OR: [
              { title: { contains: params.search, mode: 'insensitive' } },
              { code: { contains: params.search, mode: 'insensitive' } },
              { disasterType: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.incident.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
        include: {
          affectedZones: true,
          _count: {
            select: { assessments: true, reliefPlans: true, workflows: true },
          },
        },
      }),
      prisma.incident.count({ where }),
    ]);
    return { items, total };
  },

  async findById(id: string) {
    return prisma.incident.findFirst({
      where: { id, deletedAt: null },
      include: {
        affectedZones: { orderBy: { priorityScore: 'desc' } },
        assessments: { orderBy: { createdAt: 'desc' }, take: 5 },
        weatherObservations: { orderBy: { observedAt: 'desc' }, take: 5 },
        reliefPlans: { orderBy: { createdAt: 'desc' }, take: 5 },
        workflows: {
          orderBy: { startedAt: 'desc' },
          take: 5,
          include: { executions: { orderBy: { startedAt: 'asc' } } },
        },
        approvals: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });
  },

  async findByIdempotencyKey(key: string) {
    return prisma.incident.findUnique({ where: { idempotencyKey: key } });
  },

  async findPossibleDuplicate(params: { title: string; latitude: number; longitude: number }) {
    const recentWindow = new Date(Date.now() - 2 * 60 * 60 * 1000);
    return prisma.incident.findFirst({
      where: {
        deletedAt: null,
        createdAt: { gte: recentWindow },
        status: { notIn: [IncidentStatus.RESOLVED, IncidentStatus.CANCELLED] },
        latitude: { gte: params.latitude - 0.02, lte: params.latitude + 0.02 },
        longitude: { gte: params.longitude - 0.02, lte: params.longitude + 0.02 },
        title: { equals: params.title, mode: 'insensitive' },
      },
    });
  },

  async createWithZones(data: Prisma.IncidentCreateInput) {
    return prisma.incident.create({
      data,
      include: { affectedZones: true },
    });
  },

  async updateStatus(id: string, status: IncidentStatus, severity?: SeverityLevel, confirmedAt?: Date) {
    return prisma.incident.update({
      where: { id },
      data: {
        status,
        ...(severity ? { severity } : {}),
        ...(confirmedAt ? { confirmedAt } : {}),
      },
      include: { affectedZones: true },
    });
  },
};
