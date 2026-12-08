import { RoleName } from '@prisma/client';
import { prisma } from '../../config/prisma';

export const authRepository = {
  async findUserByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { role: true },
    });
  },

  async findUserById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
  },

  async findRoleByName(name: RoleName) {
    return prisma.role.findUnique({ where: { name } });
  },

  async createUser(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone?: string;
    roleId: string;
  }) {
    return prisma.user.create({
      data: {
        email: data.email.toLowerCase().trim(),
        passwordHash: data.passwordHash,
        fullName: data.fullName,
        phone: data.phone,
        roleId: data.roleId,
      },
      include: { role: true },
    });
  },

  async recordFailedAttempt(userId: string, attempts: number, lockedUntil: Date | null) {
    return prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: attempts, lockedUntil },
    });
  },

  async recordSuccessfulLogin(userId: string) {
    return prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });
  },
};
