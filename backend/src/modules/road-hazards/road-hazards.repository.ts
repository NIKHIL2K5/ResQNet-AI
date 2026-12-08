import { RoadHazardStatus, SeverityLevel } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { CreateRoadHazardInput } from './road-hazards.types';

export const roadHazardsRepository = {
  async findAll() {
    return prisma.roadSegment.findMany({ orderBy: { observedAt: 'desc' } });
  },

  async create(input: CreateRoadHazardInput) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + (input.expiresInHours ?? 12) * 60 * 60 * 1000);
    return prisma.roadSegment.create({
      data: {
        code: input.code,
        name: input.name,
        hazardStatus: input.hazardStatus,
        severity: input.severity,
        startLatitude: input.startLatitude,
        startLongitude: input.startLongitude,
        endLatitude: input.endLatitude,
        endLongitude: input.endLongitude,
        geometryGeoJson: {
          type: 'LineString',
          coordinates: [
            [input.startLongitude, input.startLatitude],
            [input.endLongitude, input.endLatitude],
          ],
        },
        source: input.source,
        verificationStatus: input.verificationStatus ?? 'UNVERIFIED',
        observedAt: now,
        expiresAt,
        notes: input.notes,
        isSimulated: input.isSimulated ?? false,
      },
    });
  },

  async updateStatus(id: string, hazardStatus: RoadHazardStatus, severity?: SeverityLevel, verificationStatus?: string) {
    return prisma.roadSegment.update({
      where: { id },
      data: {
        hazardStatus,
        ...(severity ? { severity } : {}),
        ...(verificationStatus ? { verificationStatus } : {}),
        observedAt: new Date(),
      },
    });
  },
};
