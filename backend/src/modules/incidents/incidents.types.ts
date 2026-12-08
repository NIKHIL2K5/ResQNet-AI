import { DataSourceType, IncidentStatus, SeverityLevel } from '@prisma/client';

export interface CreateIncidentInput {
  title: string;
  description: string;
  disasterType: string;
  severity: SeverityLevel;
  latitude: number;
  longitude: number;
  totalAffectedPopulation: number;
  dataSource?: DataSourceType;
  isSimulated?: boolean;
  idempotencyKey?: string;
  evidenceImageUrl?: string;
  evidenceImagePublicId?: string;
  zones?: Array<{
    name: string;
    code: string;
    latitude: number;
    longitude: number;
    radiusKm?: number;
    affectedPopulation: number;
    vulnerableCount?: number;
    severity?: SeverityLevel;
    urgencyScore?: number;
    accessVulnerability?: number;
  }>;
}
