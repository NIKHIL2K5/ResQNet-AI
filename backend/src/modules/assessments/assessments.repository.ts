import { DataSourceType, Prisma, SeverityLevel } from '@prisma/client';
import { prisma } from '../../config/prisma';

export const assessmentsRepository = {
  async findMany(incidentId?: string) {
    return prisma.assessment.findMany({
      where: incidentId ? { incidentId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  },

  async createWeatherObservation(data: {
    incidentId: string;
    locationName: string;
    latitude: number;
    longitude: number;
    temperatureC: number | null;
    precipitationMm: number | null;
    windSpeedKmh: number | null;
    weatherCode: number | null;
    forecastSummary: unknown;
    observedAt: Date;
    expiresAt: Date;
    isStale: boolean;
    source: string;
    dataSource: DataSourceType;
  }) {
    return prisma.weatherObservation.create({
      data: {
        ...data,
        forecastSummary: (data.forecastSummary ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  },

  async createAssessment(data: {
    incidentId: string;
    severity: SeverityLevel;
    urgencyScore: number;
    estimatedAffectedPopulation: number;
    estimatedResourceRequirements: unknown;
    evidence: unknown;
    confidenceScore: number;
    uncertaintyNotes: string;
    recommendations: unknown;
    generatedBy: string;
    providerUsed?: string | null;
    modelUsed?: string | null;
    isDeterministicFallback: boolean;
    dataSource: DataSourceType;
    ragCitations?: Prisma.InputJsonValue;
  }) {
    return prisma.assessment.create({
      data: {
        incidentId: data.incidentId,
        severity: data.severity,
        urgencyScore: data.urgencyScore,
        estimatedAffectedPopulation: data.estimatedAffectedPopulation,
        estimatedResourceRequirements: data.estimatedResourceRequirements as Prisma.InputJsonValue,
        evidence: data.evidence as Prisma.InputJsonValue,
        confidenceScore: data.confidenceScore,
        uncertaintyNotes: data.uncertaintyNotes,
        recommendations: data.recommendations as Prisma.InputJsonValue,
        generatedBy: data.generatedBy,
        providerUsed: data.providerUsed ?? null,
        modelUsed: data.modelUsed ?? null,
        isDeterministicFallback: data.isDeterministicFallback,
        dataSource: data.dataSource,
        ragCitations: data.ragCitations ?? [],
      },
    });
  },
};
