import { RoleName } from '@prisma/client';
import { prisma } from '../../config/prisma';

export const usersRepository = {
  async findAll(skip: number, take: number) {
    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where: { deletedAt: null },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          isActive: true,
          lastLoginAt: true,
          avatarCloudinaryUrl: true,
          role: { select: { name: true, description: true } },
          createdAt: true,
        },
      }),
      prisma.user.count({ where: { deletedAt: null } }),
    ]);
    return { items, total };
  },

  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
  },

  async updateRoleAndStatus(id: string, roleName: RoleName, isActive?: boolean) {
    const role = await prisma.role.findUnique({ where: { name: roleName } });
    if (!role) return null;
    return prisma.user.update({
      where: { id },
      data: {
        roleId: role.id,
        ...(isActive !== undefined ? { isActive } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        role: { select: { name: true } },
      },
    });
  },
};
