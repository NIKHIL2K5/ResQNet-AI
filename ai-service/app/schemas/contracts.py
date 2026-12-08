from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ProviderAttemptLog(BaseModel):
    provider: str
    model: str
    attemptNumber: int
    success: bool
    latencyMs: int
    httpStatus: Optional[int] = None
    errorCategory: Optional[str] = None
    errorMessage: Optional[str] = None


class AIGatewayResponse(BaseModel):
    success: bool
    provider: Optional[str] = None
    model: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    attempts: List[ProviderAttemptLog] = Field(default_factory=list)
    latencyMs: int = 0
    fallbackUsed: bool = False
    fallbackReason: Optional[str] = None
    errorCode: Optional[str] = None
    deterministicFallbackInvoked: bool = False


class AgentExecutionRecord(BaseModel):
    executionId: str
    workflowId: str
    agentName: str
    status: str
    provider: Optional[str] = None
    model: Optional[str] = None
    fallbackUsed: bool = False
    fallbackReason: Optional[str] = None
    latencyMs: int = 0
    retryCount: int = 0
    errorCategory: Optional[str] = None
    errorMessage: Optional[str] = None
    outputSummary: Dict[str, Any] = Field(default_factory=dict)
    startedAt: str
    completedAt: Optional[str] = None


class WorkflowRunRequest(BaseModel):
    workflowId: str
    idempotencyKey: str
    incidentId: str
    incidentPayload: Dict[str, Any]
    affectedZones: List[Dict[str, Any]] = Field(default_factory=list)
    warehouses: List[Dict[str, Any]] = Field(default_factory=list)
    inventoryItems: List[Dict[str, Any]] = Field(default_factory=list)
    suppliers: List[Dict[str, Any]] = Field(default_factory=list)
    vehicles: List[Dict[str, Any]] = Field(default_factory=list)
    drivers: List[Dict[str, Any]] = Field(default_factory=list)
    roadSegments: List[Dict[str, Any]] = Field(default_factory=list)
    weatherObservations: List[Dict[str, Any]] = Field(default_factory=list)
    planningConfig: Dict[str, Any] = Field(default_factory=dict)
    ragContextByAgent: Dict[str, List[Dict[str, Any]]] = Field(default_factory=dict)


class WorkflowRunResponse(BaseModel):
    workflowId: str
    incidentId: str
    finalState: str
    aiUnavailable: bool
    severity: Optional[str] = None
    assessment: Optional[Dict[str, Any]] = None
    proposedPlan: Optional[Dict[str, Any]] = None
    supervisorReview: Optional[Dict[str, Any]] = None
    notificationsDraft: List[Dict[str, Any]] = Field(default_factory=list)
    executions: List[AgentExecutionRecord] = Field(default_factory=list)
    ragCitations: List[Dict[str, Any]] = Field(default_factory=list)
    totalLatencyMs: int = 0


# Strict Agent Output Schemas
class MonitoringOutput(BaseModel):
    candidateValid: bool
    detectedThresholds: List[str] = Field(default_factory=list)
    staleOrConflictingSignals: List[str] = Field(default_factory=list)
    requiresManualConfirmation: bool = True
    summary: str


class AssessmentOutput(BaseModel):
    severity: str
    urgency: float = Field(ge=0.0, le=1.0)
    affected_population: int = Field(ge=0)
    affected_zones: List[str] = Field(default_factory=list)
    estimated_resource_requirements: Dict[str, Any] = Field(default_factory=dict)
    evidence: List[str] = Field(default_factory=list)
    confidence: float = Field(ge=0.0, le=1.0)
    uncertainty: str
    recommendations: List[str] = Field(default_factory=list)


class ResourceDiscoveryOutput(BaseModel):
    eligibleWarehouseIds: List[str] = Field(default_factory=list)
    shortagesDetected: List[str] = Field(default_factory=list)
    supplierBackupRecommended: bool = False
    summary: str


class FleetDiscoveryOutput(BaseModel):
    eligibleVehicleIds: List[str] = Field(default_factory=list)
    totalCapacityKg: float = Field(ge=0.0)
    constraints: List[str] = Field(default_factory=list)
    summary: str


class RouteEvaluationOutput(BaseModel):
    excludedRoadCodes: List[str] = Field(default_factory=list)
    routeWarnings: List[str] = Field(default_factory=list)
    safeCorridorAvailable: bool = True
    summary: str


class CoordinationOutput(BaseModel):
    prioritizedZoneOrder: List[str] = Field(default_factory=list)
    explanation: str
    unmetDemandWarnings: List[str] = Field(default_factory=list)
    assumptionsNote: str


class CommunicationOutput(BaseModel):
    operatorBrief: str
    notificationTitle: str
    notificationBody: str
    isDraft: bool = True


class SupervisorOutput(BaseModel):
    recommendation: str
    consistencyPassed: bool
    conflictsFound: List[str] = Field(default_factory=list)
    missingInformation: List[str] = Field(default_factory=list)
    requiresHumanApproval: bool = True
    rationale: str
