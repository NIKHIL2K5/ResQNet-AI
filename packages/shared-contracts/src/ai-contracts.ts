import { AgentExecutionStatus, AgentName, SeverityLevel, WorkflowState } from './enums';

export interface ProviderAttemptLog {
  provider: string;
  model: string;
  attemptNumber: number;
  success: boolean;
  latencyMs: number;
  httpStatus?: number | null;
  errorCategory?: string | null;
  errorMessage?: string | null;
}

export interface AIGatewayResponse<T = Record<string, unknown>> {
  success: boolean;
  provider: string | null;
  model: string | null;
  data: T | null;
  attempts: ProviderAttemptLog[];
  latencyMs: number;
  fallbackUsed: boolean;
  fallbackReason?: string | null;
  errorCode?: string | null;
  deterministicFallbackInvoked: boolean;
}

export interface AgentExecutionRecordDTO {
  executionId: string;
  workflowId: string;
  agentName: AgentName;
  status: AgentExecutionStatus;
  provider?: string | null;
  model?: string | null;
  fallbackUsed: boolean;
  fallbackReason?: string | null;
  latencyMs: number;
  retryCount: number;
  errorCategory?: string | null;
  errorMessage?: string | null;
  outputSummary: Record<string, unknown>;
  startedAt: string;
  completedAt?: string | null;
}

export interface WorkflowRunRequestDTO {
  workflowId: string;
  idempotencyKey: string;
  incidentId: string;
  incidentPayload: Record<string, unknown>;
  affectedZones: Array<Record<string, unknown>>;
  warehouses: Array<Record<string, unknown>>;
  inventoryItems: Array<Record<string, unknown>>;
  suppliers: Array<Record<string, unknown>>;
  vehicles: Array<Record<string, unknown>>;
  drivers: Array<Record<string, unknown>>;
  roadSegments: Array<Record<string, unknown>>;
  weatherObservations: Array<Record<string, unknown>>;
  planningConfig: {
    planningPeriodDays: number;
    perPersonRates: Record<string, { rate: number; unit: string }>;
    priorityWeights: {
      urgency: number;
      populationAffected: number;
      riskSeverity: number;
      accessVulnerability: number;
    };
    preferredProvider?: string;
    fallbackEnabled: boolean;
    maxWorkflowSeconds: number;
  };
  ragContextByAgent?: Record<string, Array<Record<string, unknown>>>;
}

export interface WorkflowRunResponseDTO {
  workflowId: string;
  incidentId: string;
  finalState: WorkflowState;
  aiUnavailable: boolean;
  severity?: SeverityLevel;
  assessment: Record<string, unknown> | null;
  proposedPlan: Record<string, unknown> | null;
  supervisorReview: Record<string, unknown> | null;
  notificationsDraft: Array<Record<string, unknown>>;
  executions: AgentExecutionRecordDTO[];
  ragCitations?: Array<Record<string, unknown>>;
  totalLatencyMs: number;
}
