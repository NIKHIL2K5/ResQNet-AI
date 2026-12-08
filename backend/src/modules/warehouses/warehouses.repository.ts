import { prisma } from '../../config/prisma';
import { CreateWarehouseInput } from './warehouses.types';

export const warehousesRepository = {
  async findAll() {
    return prisma.warehouse.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
      include: {
        inventoryItems: { orderBy: { category: 'asc' } },
        _count: { select: { vehicles: true, reliefOrders: true } },
      },
    });
  },

  async findById(id: string) {
    return prisma.warehouse.findFirst({
      where: { id, deletedAt: null },
      include: { inventoryItems: true, vehicles: true },
    });
  },

  async create(input: CreateWarehouseInput) {
    return prisma.warehouse.create({
      data: {
        ...input,
        dataSource: input.isSimulated ? 'SIMULATED' : 'MANUAL_VERIFIED',
      },
    });
  },

  async updateAvailability(id: string, isAvailable: boolean) {
    return prisma.warehouse.update({
      where: { id },
      data: { isAvailable },
    });
  },
};
