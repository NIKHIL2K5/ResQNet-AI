import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AuditLogFilter, CreateAuditLogInput } from './audit-logs.types';

export const auditLogsRepository = {
  async create(input: CreateAuditLogInput) {
    return prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        correlationId: input.correlationId ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        beforeState: (input.beforeState ?? undefined) as Prisma.InputJsonValue | undefined,
        afterState: (input.afterState ?? undefined) as Prisma.InputJsonValue | undefined,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  },

  async findMany(filter: AuditLogFilter) {
    const where: Prisma.AuditLogWhereInput = {
      ...(filter.resourceType ? { resourceType: filter.resourceType } : {}),
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.actorId ? { actorId: filter.actorId } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: filter.skip,
        take: filter.take,
        include: {
          actor: { select: { id: true, email: true, fullName: true } },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return { items, total };
  },
};
