import { Prisma, ReliefPlanStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';

export const reliefPlansRepository = {
  async findAll(incidentId?: string) {
    return prisma.reliefPlan.findMany({
      where: incidentId ? { incidentId } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        incident: { select: { id: true, code: true, title: true, severity: true, isSimulated: true } },
        approvals: { orderBy: { createdAt: 'desc' }, take: 1 },
        _count: { select: { reliefOrders: true, reservations: true } },
      },
    });
  },

  async findById(id: string) {
    return prisma.reliefPlan.findUnique({
      where: { id },
      include: {
        incident: { include: { affectedZones: true } },
        approvals: { include: { reviewer: { select: { id: true, fullName: true, email: true } } } },
        routes: { include: { warehouse: true, affectedZone: true, vehicle: true } },
        reservations: true,
        reliefOrders: { include: { items: true, deliveries: true } },
      },
    });
  },

  async findByIdempotencyKey(key: string) {
    return prisma.reliefPlan.findUnique({ where: { idempotencyKey: key } });
  },

  async supersedeOldDrafts(incidentId: string) {
    return prisma.reliefPlan.updateMany({
      where: {
        incidentId,
        status: { in: [ReliefPlanStatus.DRAFT, ReliefPlanStatus.POLICY_VALIDATED, ReliefPlanStatus.PENDING_APPROVAL] },
      },
      data: { status: ReliefPlanStatus.SUPERSEDED },
    });
  },

  async create(data: Prisma.ReliefPlanCreateInput) {
    return prisma.reliefPlan.create({
      data,
      include: { incident: true, approvals: true },
    });
  },
};
