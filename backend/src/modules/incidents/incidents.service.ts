import { DataSourceType, IncidentStatus, KnowledgeCategory, RoleName, SeverityLevel } from '@prisma/client';
import { SOCKET_EVENTS } from '@resqnet/shared-contracts';
import { ConflictError, NotFoundError } from '../../common/errors';
import { emitPersistedEvent } from '../../realtime/socket';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { computeZonePriorityScores } from '../optimization/deterministic-optimizer';
import { ragService } from '../rag/rag.service';
import { incidentsRepository } from './incidents.repository';
import { CreateIncidentInput } from './incidents.types';

export const incidentsService = {
  async list(params: {
    status?: IncidentStatus;
    severity?: SeverityLevel;
    isSimulated?: boolean;
    search?: string;
    skip: number;
    take: number;
  }) {
    return incidentsRepository.findMany(params);
  },

  async getById(id: string) {
    const incident = await incidentsRepository.findById(id);
    if (!incident) throw new NotFoundError('Incident');
    return incident;
  },

  async create(
    input: CreateIncidentInput,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    if (input.idempotencyKey) {
      const existingByKey = await incidentsRepository.findByIdempotencyKey(input.idempotencyKey);
      if (existingByKey) return existingByKey;
    }

    const duplicate = await incidentsRepository.findPossibleDuplicate({
      title: input.title,
      latitude: input.latitude,
      longitude: input.longitude,
    });
    if (duplicate) {
      throw new ConflictError(
        `A matching active incident (${duplicate.code}) already exists near these coordinates.`
      );
    }

    const code = `INC-${input.isSimulated ? 'SIM' : 'OPS'}-${Date.now().toString(36).toUpperCase()}`;
    const scoredZones = input.zones?.length
      ? computeZonePriorityScores(
          input.zones.map((z, idx) => ({
            id: `temp-${idx}`,
            name: z.name,
            latitude: z.latitude,
            longitude: z.longitude,
            affectedPopulation: z.affectedPopulation,
            severity: (z.severity ?? input.severity) as unknown as import('@resqnet/shared-contracts').SeverityLevel,
            urgencyScore: z.urgencyScore ?? 0.6,
            accessVulnerability: z.accessVulnerability ?? 0.5,
          }))
        )
      : [];

    const totalPop =
      input.totalAffectedPopulation > 0
        ? input.totalAffectedPopulation
        : (input.zones ?? []).reduce((s, z) => s + z.affectedPopulation, 0);

    const created = await incidentsRepository.createWithZones({
      code,
      title: input.title,
      description: input.description,
      disasterType: input.disasterType,
      status: IncidentStatus.REPORTED,
      severity: input.severity,
      latitude: input.latitude,
      longitude: input.longitude,
      geoJson: { type: 'Point', coordinates: [input.longitude, input.latitude] },
      totalAffectedPopulation: totalPop,
      dataSource: input.isSimulated ? DataSourceType.SIMULATED : input.dataSource ?? DataSourceType.MANUAL_VERIFIED,
      isSimulated: input.isSimulated ?? false,
      idempotencyKey: input.idempotencyKey,
      evidenceImageUrl: input.evidenceImageUrl,
      evidenceImagePublicId: input.evidenceImagePublicId,
      reportedBy: { connect: { id: actor.userId } },
      affectedZones: input.zones?.length
        ? {
            create: input.zones.map((z, idx) => ({
              name: z.name,
              code: z.code,
              latitude: z.latitude,
              longitude: z.longitude,
              radiusKm: z.radiusKm ?? 2.5,
              affectedPopulation: z.affectedPopulation,
              vulnerableCount: z.vulnerableCount ?? 0,
              severity: z.severity ?? input.severity,
              urgencyScore: z.urgencyScore ?? 0.6,
              accessVulnerability: z.accessVulnerability ?? 0.5,
              priorityScore: scoredZones[idx]?.priorityScore ?? 0.5,
              dataSource: input.isSimulated ? DataSourceType.SIMULATED : DataSourceType.MANUAL_VERIFIED,
              isSimulated: input.isSimulated ?? false,
            })),
          }
        : undefined,
    });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'INCIDENT_CREATED',
      resourceType: 'Incident',
      resourceId: created.id,
      correlationId: actor.correlationId,
      afterState: { code: created.code, severity: created.severity, isSimulated: created.isSimulated },
    });

    emitPersistedEvent(SOCKET_EVENTS.INCIDENT_CREATED, created, {
      incidentId: created.id,
      correlationId: actor.correlationId,
      isSimulated: created.isSimulated,
    });

    return created;
  },

  async confirm(id: string, actor: { userId: string; role: string; correlationId?: string }) {
    const existing = await incidentsRepository.findById(id);
    if (!existing) throw new NotFoundError('Incident');

    const updated = await incidentsRepository.updateStatus(
      id,
      IncidentStatus.CONFIRMED,
      undefined,
      new Date()
    );

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'INCIDENT_CONFIRMED',
      resourceType: 'Incident',
      resourceId: id,
      correlationId: actor.correlationId,
      beforeState: { status: existing.status },
      afterState: { status: updated.status },
    });

    emitPersistedEvent(SOCKET_EVENTS.INCIDENT_UPDATED, updated, {
      incidentId: id,
      correlationId: actor.correlationId,
      isSimulated: updated.isSimulated,
    });
    return updated;
  },

  async updateStatus(
    id: string,
    status: IncidentStatus,
    severity: SeverityLevel | undefined,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const existing = await incidentsRepository.findById(id);
    if (!existing) throw new NotFoundError('Incident');

    const updated = await incidentsRepository.updateStatus(id, status, severity);
    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'INCIDENT_STATUS_UPDATED',
      resourceType: 'Incident',
      resourceId: id,
      correlationId: actor.correlationId,
      beforeState: { status: existing.status, severity: existing.severity },
      afterState: { status: updated.status, severity: updated.severity },
    });

    emitPersistedEvent(SOCKET_EVENTS.INCIDENT_UPDATED, updated, {
      incidentId: id,
      correlationId: actor.correlationId,
      isSimulated: updated.isSimulated,
    });
    return updated;
  },

  async getRagGuidance(id: string, actor: { userId: string; role: string; correlationId?: string }) {
    const incident = await incidentsRepository.findById(id);
    if (!incident) throw new NotFoundError('Incident');

    return ragService.queryWithCitations(
      {
        query: `${incident.disasterType} emergency response SOP, triage considerations, and missing field verification for incident: ${incident.title}. ${incident.description}`.slice(0, 800),
        module: 'incidents',
        incidentId: incident.id,
        categories: [
          KnowledgeCategory.EMERGENCY_SOP,
          KnowledgeCategory.DISASTER_GUIDELINE,
          KnowledgeCategory.GOVERNMENT_MANUAL,
          KnowledgeCategory.FLOOD_RESPONSE,
          KnowledgeCategory.EARTHQUAKE_RESPONSE,
          KnowledgeCategory.CYCLONE_RESPONSE,
        ],
        disasterType: incident.disasterType,
        topK: 5,
      },
      { userId: actor.userId, role: actor.role as RoleName, correlationId: actor.correlationId }
    );
  },
};
