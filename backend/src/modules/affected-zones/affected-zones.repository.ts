import { prisma } from '../../config/prisma';
import { CreateAffectedZoneInput } from './affected-zones.types';

export const affectedZonesRepository = {
  async findMany(incidentId?: string) {
    return prisma.affectedZone.findMany({
      where: incidentId ? { incidentId } : undefined,
      orderBy: { priorityScore: 'desc' },
    });
  },

  async create(input: CreateAffectedZoneInput & { priorityScore: number; isSimulated: boolean }) {
    return prisma.affectedZone.create({
      data: {
        incidentId: input.incidentId,
        name: input.name,
        code: input.code,
        latitude: input.latitude,
        longitude: input.longitude,
        radiusKm: input.radiusKm ?? 2.5,
        affectedPopulation: input.affectedPopulation,
        vulnerableCount: input.vulnerableCount ?? 0,
        severity: input.severity ?? 'MODERATE',
        urgencyScore: input.urgencyScore ?? 0.6,
        accessVulnerability: input.accessVulnerability ?? 0.5,
        priorityScore: input.priorityScore,
        isSimulated: input.isSimulated,
        dataSource: input.isSimulated ? 'SIMULATED' : 'MANUAL_VERIFIED',
      },
    });
  },
};
