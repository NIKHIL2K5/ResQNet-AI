import { VehicleStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { CreateVehicleInput } from './fleet.types';

export const fleetRepository = {
  async findAll() {
    return prisma.vehicle.findMany({
      include: {
        warehouse: { select: { id: true, code: true, name: true } },
        assignedDriver: { select: { id: true, employeeCode: true, fullName: true, phone: true, status: true } },
      },
      orderBy: { registrationNo: 'asc' },
    });
  },

  async findById(id: string) {
    return prisma.vehicle.findUnique({
      where: { id },
      include: { warehouse: true, assignedDriver: true },
    });
  },

  async create(input: CreateVehicleInput) {
    return prisma.vehicle.create({ data: input });
  },

  async updateTelemetry(id: string, latitude: number, longitude: number, status?: VehicleStatus) {
    return prisma.vehicle.update({
      where: { id },
      data: {
        currentLatitude: latitude,
        currentLongitude: longitude,
        lastGpsUpdateAt: new Date(),
        ...(status ? { status } : {}),
      },
    });
  },

  async updateStatus(id: string, status: VehicleStatus) {
    return prisma.vehicle.update({
      where: { id },
      data: { status },
    });
  },
};
