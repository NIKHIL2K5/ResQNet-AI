import { DataSourceType, KnowledgeCategory, Prisma, RoleName } from '@prisma/client';
import { SOCKET_EVENTS } from '@resqnet/shared-contracts';
import { NotFoundError } from '../../common/errors';
import { prisma } from '../../config/prisma';
import { fetchOpenMeteoWeather } from '../../integrations/external-apis';
import { emitPersistedEvent } from '../../realtime/socket';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { calculateDemandForZone, DEFAULT_PLANNING_CONFIG } from '../optimization/deterministic-optimizer';
import { ragService } from '../rag/rag.service';
import { assessmentsRepository } from './assessments.repository';
import { RunAssessmentInput } from './assessments.types';

export const assessmentsService = {
  async list(incidentId?: string) {
    return assessmentsRepository.findMany(incidentId);
  },

  async runDeterministicAssessment(
    input: RunAssessmentInput,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const incident = await prisma.incident.findUnique({
      where: { id: input.incidentId },
      include: { affectedZones: true, weatherObservations: { orderBy: { observedAt: 'desc' }, take: 3 } },
    });
    if (!incident) throw new NotFoundError('Incident');

    let liveWeatherRecord = null;
    const evidence: string[] = [
      `Supplied affected population: ${incident.totalAffectedPopulation} across ${incident.affectedZones.length} zone(s).`,
    ];

    if (input.fetchLiveWeather) {
      const weather = await fetchOpenMeteoWeather(incident.latitude, incident.longitude);
      if (weather.ok) {
        liveWeatherRecord = await assessmentsRepository.createWeatherObservation({
          incidentId: incident.id,
          locationName: incident.title,
          latitude: incident.latitude,
          longitude: incident.longitude,
          temperatureC: weather.temperatureC,
          precipitationMm: weather.precipitationMm,
          windSpeedKmh: weather.windSpeedKmh,
          weatherCode: weather.weatherCode,
          forecastSummary: weather.forecastSummary,
          observedAt: weather.observedAt,
          expiresAt: weather.expiresAt,
          isStale: weather.isStale,
          source: weather.source,
          dataSource: DataSourceType.LIVE_EXTERNAL,
        });
        evidence.push(
          `Open-Meteo live reading: precip ${weather.precipitationMm ?? 0}mm, wind ${weather.windSpeedKmh ?? 0} km/h (Note: rainfall forecast does not equal verified ground flooding).`
        );
      } else {
        evidence.push(`Open-Meteo unavailable (${weather.error}); relying on existing incident observations.`);
      }
    }

    const totalPop =
      incident.totalAffectedPopulation > 0
        ? incident.totalAffectedPopulation
        : incident.affectedZones.reduce((s, z) => s + z.affectedPopulation, 0);

    const demand = calculateDemandForZone(totalPop, {
      ...DEFAULT_PLANNING_CONFIG,
      planningPeriodDays: input.planningPeriodDays ?? 3,
    });

    const ragGuidance = await ragService
      .retrieveChunks(
        {
          query: `${incident.disasterType} weather precipitation wind flood emergency assessment SOP ${incident.title}`.slice(0, 500),
          module: 'assessments',
          incidentId: incident.id,
          categories: [
            KnowledgeCategory.FLOOD_RESPONSE,
            KnowledgeCategory.CYCLONE_RESPONSE,
            KnowledgeCategory.DISASTER_GUIDELINE,
            KnowledgeCategory.EMERGENCY_SOP,
          ],
          disasterType: incident.disasterType,
          topK: 4,
        },
        { userId: actor.userId, role: actor.role as RoleName, correlationId: actor.correlationId }
      )
      .catch(() => null);

    const ragNotes =
      ragGuidance && ragGuidance.citations.length > 0
        ? ragGuidance.citations.map(
            (c) => `SOP Guidance [${c.documentName}, p.${c.pageNumber}]: ${c.excerpt}...`
          )
        : ['No sufficiently relevant weather-assessment SOP evidence retrieved; verify field conditions directly.'];

    const assessment = await assessmentsRepository.createAssessment({
      incidentId: incident.id,
      severity: incident.severity,
      urgencyScore: incident.severity === 'CRITICAL' ? 0.92 : incident.severity === 'HIGH' ? 0.78 : 0.55,
      estimatedAffectedPopulation: totalPop,
      estimatedResourceRequirements: demand,
      evidence: [...evidence, ...ragNotes],
      confidenceScore: incident.affectedZones.length > 0 ? 0.85 : 0.62,
      uncertaintyNotes: incident.isSimulated
        ? 'SIMULATED scenario data. Deterministic demand uses configurable demonstrator per-person rates. Live weather cannot be replaced by SOP documents.'
        : 'Demand computed deterministically from supplied population figures; ground verification recommended. Live weather cannot be replaced by SOP documents.',
      recommendations: [
        'Validate road hazard statuses before finalizing convoy routes.',
        'Require human coordinator approval prior to inventory reservation and vehicle dispatch.',
        ...(ragGuidance?.citations.length
          ? [`Cross-check field operations against ${ragGuidance.citations[0].documentName} (v${ragGuidance.citations[0].version}).`]
          : []),
      ],
      generatedBy: 'deterministic-assessment-engine',
      isDeterministicFallback: true,
      dataSource: incident.isSimulated ? DataSourceType.SIMULATED : DataSourceType.MANUAL_VERIFIED,
      ragCitations: (ragGuidance?.citations ?? []) as unknown as Prisma.InputJsonValue,
    });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'ASSESSMENT_CREATED',
      resourceType: 'Assessment',
      resourceId: assessment.id,
      correlationId: actor.correlationId,
      afterState: { incidentId: incident.id, severity: assessment.severity, totalPop },
    });

    emitPersistedEvent(
      SOCKET_EVENTS.ASSESSMENT_COMPLETED,
      { assessment, weatherObservation: liveWeatherRecord },
      { incidentId: incident.id, correlationId: actor.correlationId, isSimulated: incident.isSimulated }
    );

    return { assessment, weatherObservation: liveWeatherRecord };
  },
};
