import { ApprovalStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';

export const approvalsRepository = {
  async findAll(status?: ApprovalStatus) {
    return prisma.approval.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        incident: { select: { id: true, code: true, title: true, severity: true, isSimulated: true } },
        reliefPlan: true,
        reviewer: { select: { id: true, fullName: true, email: true } },
      },
    });
  },

  async findById(id: string) {
    return prisma.approval.findUnique({
      where: { id },
      include: {
        incident: { include: { affectedZones: true } },
        reliefPlan: true,
        reviewer: { select: { id: true, fullName: true, email: true } },
      },
    });
  },
};
