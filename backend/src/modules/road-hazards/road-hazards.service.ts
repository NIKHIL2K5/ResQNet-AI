import { RoadHazardStatus, SeverityLevel } from '@prisma/client';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { roadHazardsRepository } from './road-hazards.repository';
import { CreateRoadHazardInput } from './road-hazards.types';

export const roadHazardsService = {
  async list() {
    const now = new Date();
    const items = await roadHazardsRepository.findAll();
    return items.map((seg) => ({
      ...seg,
      isExpired: Boolean(seg.expiresAt && seg.expiresAt <= now),
    }));
  },

  async create(input: CreateRoadHazardInput, actor: { userId: string; role: string; correlationId?: string }) {
    const created = await roadHazardsRepository.create(input);
    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'ROAD_HAZARD_CREATED',
      resourceType: 'RoadSegment',
      resourceId: created.id,
      correlationId: actor.correlationId,
      afterState: created,
    });
    return created;
  },

  async updateStatus(
    id: string,
    hazardStatus: RoadHazardStatus,
    severity: SeverityLevel | undefined,
    verificationStatus: string | undefined,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const updated = await roadHazardsRepository.updateStatus(id, hazardStatus, severity, verificationStatus);
    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'ROAD_HAZARD_UPDATED',
      resourceType: 'RoadSegment',
      resourceId: id,
      correlationId: actor.correlationId,
      afterState: { hazardStatus, severity, verificationStatus },
    });
    return updated;
  },
};
