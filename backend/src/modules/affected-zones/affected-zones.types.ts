import { SeverityLevel } from '@prisma/client';

export interface CreateAffectedZoneInput {
  incidentId: string;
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
}
