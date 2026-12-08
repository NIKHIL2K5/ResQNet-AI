import { RoadHazardStatus, SeverityLevel } from '@prisma/client';

export interface CreateRoadHazardInput {
  code: string;
  name: string;
  hazardStatus: RoadHazardStatus;
  severity: SeverityLevel;
  startLatitude: number;
  startLongitude: number;
  endLatitude: number;
  endLongitude: number;
  source: string;
  verificationStatus?: string;
  expiresInHours?: number;
  notes?: string;
  isSimulated?: boolean;
}
