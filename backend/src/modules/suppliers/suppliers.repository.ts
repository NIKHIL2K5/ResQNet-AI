import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { CreateSupplierInput } from './suppliers.types';

export const suppliersRepository = {
  async findAll() {
    return prisma.supplier.findMany({ orderBy: { name: 'asc' } });
  },

  async create(input: CreateSupplierInput) {
    return prisma.supplier.create({
      data: {
        ...input,
        categories: input.categories as Prisma.InputJsonValue,
      },
    });
  },
};
