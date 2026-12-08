import { prisma } from '../../config/prisma';
import { CreateDriverInput } from './drivers.types';

export const driversRepository = {
  async findAll() {
    return prisma.driver.findMany({
      include: { vehicles: { select: { id: true, registrationNo: true, name: true, status: true } } },
      orderBy: { fullName: 'asc' },
    });
  },
  async create(input: CreateDriverInput) {
    return prisma.driver.create({ data: input });
  },
};
