import { DataSourceType, RoleName, SeverityLevel } from './enums';

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    correlationId?: string;
    timestamp: string;
    contractVersion: string;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    correlationId?: string;
  };
}

export interface AuthUserDTO {
  id: string;
  email: string;
  fullName: string;
  role: RoleName;
  avatarUrl?: string | null;
  isActive: boolean;
}

export interface CoordinatesDTO {
  latitude: number;
  longitude: number;
}

export interface MediaAttachmentDTO {
  cloudinaryUrl: string;
  cloudinaryPublicId: string;
  caption?: string;
  uploadedAt: string;
  sourceType: DataSourceType;
}

export interface PlanningAssumptionsDTO {
  planningPeriodDays: number;
  ratesPerPersonPerDay: Record<string, { rate: number; unit: string }>;
  priorityWeights: {
    urgency: number;
    populationAffected: number;
    riskSeverity: number;
    accessVulnerability: number;
  };
  disclaimer: string;
}

export interface IncidentSummaryDTO {
  id: string;
  code: string;
  title: string;
  disasterType: string;
  status: string;
  severity: SeverityLevel;
  latitude: number;
  longitude: number;
  totalAffectedPopulation: number;
  dataSource: DataSourceType;
  isSimulated: boolean;
  createdAt: string;
}
