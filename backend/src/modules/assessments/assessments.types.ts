import { SeverityLevel } from '@prisma/client';

export interface RunAssessmentInput {
  incidentId: string;
  fetchLiveWeather?: boolean;
  planningPeriodDays?: number;
}

export interface AssessmentOutput {
  severity: SeverityLevel;
  urgencyScore: number;
  estimatedAffectedPopulation: number;
  estimatedResourceRequirements: Record<string, unknown>;
  evidence: string[];
  confidenceScore: number;
  uncertaintyNotes: string;
  recommendations: string[];
}
