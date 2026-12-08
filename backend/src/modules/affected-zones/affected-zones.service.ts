import { NotFoundError } from '../../common/errors';
import { prisma } from '../../config/prisma';
import { computeZonePriorityScores } from '../optimization/deterministic-optimizer';
import { affectedZonesRepository } from './affected-zones.repository';
import { CreateAffectedZoneInput } from './affected-zones.types';

export const affectedZonesService = {
  async list(incidentId?: string) {
    return affectedZonesRepository.findMany(incidentId);
  },

  async create(input: CreateAffectedZoneInput) {
    const incident = await prisma.incident.findUnique({ where: { id: input.incidentId } });
    if (!incident) throw new NotFoundError('Incident');

    const [scored] = computeZonePriorityScores([
      {
        id: 'new',
        name: input.name,
        latitude: input.latitude,
        longitude: input.longitude,
        affectedPopulation: input.affectedPopulation,
        severity: (input.severity ?? incident.severity) as unknown as import('@resqnet/shared-contracts').SeverityLevel,
        urgencyScore: input.urgencyScore ?? 0.6,
        accessVulnerability: input.accessVulnerability ?? 0.5,
      },
    ]);

    return affectedZonesRepository.create({
      ...input,
      priorityScore: scored.priorityScore,
      isSimulated: incident.isSimulated,
    });
  },
};
