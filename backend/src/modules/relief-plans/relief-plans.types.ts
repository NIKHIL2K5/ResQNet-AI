import { AutonomyMode } from '../autonomy/autonomy-governor';

export interface GenerateReliefPlanInput {
  incidentId: string;
  planningPeriodDays?: number;
  preferredProvider?: string;
  fallbackEnabled?: boolean;
  autonomyMode?: AutonomyMode;
  idempotencyKey?: string;
}
