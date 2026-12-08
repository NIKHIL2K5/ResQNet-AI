export type ApiRecord = Record<string, unknown>;

export interface GeoLineString {
  type?: string;
  coordinates?: number[][];
}

export interface IncidentSummary {
  id: string;
  code: string;
  title: string;
  description?: string;
  disasterType?: string;
  severity: string;
  status: string;
  latitude: number;
  longitude: number;
  locationName?: string;
  totalAffectedPopulation: number;
  evidenceImageUrl?: string | null;
  isSimulated?: boolean;
  createdAt?: string;
  affectedZones?: AffectedZoneRecord[];
  weatherObservations?: WeatherObservationRecord[];
  workflows?: WorkflowRunRecord[];
  reliefPlans?: ReliefPlanRecord[];
}

export interface AffectedZoneRecord {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusKm?: number;
  severity: string;
  affectedPopulation?: number;
  priorityScore?: number;
  vulnerableCount?: number;
  isSimulated?: boolean;
}

export interface WeatherObservationRecord {
  id: string;
  temperatureC?: number;
  precipitationMm?: number;
  windSpeedKmh?: number;
  conditionSummary?: string;
  severity?: string;
  observedAt: string;
  source?: string;
  dataSource?: string;
  isStale?: boolean;
  isSimulated?: boolean;
}

export interface WarehouseRecord {
  id: string;
  code: string;
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  isAvailable: boolean;
  isSimulated?: boolean;
  capacityUnits?: number;
  capacityKg?: number;
}

export interface SupplierRecord {
  id: string;
  code: string;
  name: string;
  category?: string;
  categories?: string[];
  latitude: number;
  longitude: number;
  contactName?: string;
  contactPhone?: string;
  leadTimeHours?: number;
  isVerified?: boolean;
  isSimulated?: boolean;
}

export interface InventoryItemRecord {
  id: string;
  sku: string;
  batchNumber?: string;
  name: string;
  category: string;
  quantityOnHand: number;
  quantityReserved: number;
  availableQuantity?: number;
  isLowStock?: boolean;
  unit?: string;
  isExpired?: boolean;
  expiresAt: string;
  warehouse?: { id: string; name: string };
}

export interface VehicleRecord {
  id: string;
  registrationNo: string;
  name?: string;
  vehicleType?: string;
  status: string;
  capacityKg?: number;
  maxWeightKg?: number;
  gpsStatus?: string;
  waterFordingCapable?: boolean;
  currentLatitude: number | null;
  currentLongitude: number | null;
  isSimulated?: boolean;
  driver?: { id: string; fullName: string } | null;
  assignedDriver?: { id: string; fullName: string } | null;
}

export interface DriverRecord {
  id: string;
  employeeCode?: string;
  fullName: string;
  phone?: string;
  licenseNumber?: string;
  status: string;
}

export interface RoadHazardRecord {
  id: string;
  name: string;
  hazardStatus: string;
  notes?: string | null;
  source?: string;
  geometryGeoJson?: GeoLineString | null;
  isSimulated?: boolean;
}

export interface RouteRecord {
  id: string;
  name?: string;
  distanceKm?: number;
  estimatedMinutes?: number;
  status?: string;
  isFeasible?: boolean;
  providerSource?: string;
  geometryGeoJson?: GeoLineString | null;
  avoidedHazardIds?: string[];
  warehouse?: { id?: string; name: string };
  affectedZone?: { id?: string; name: string };
}

export interface RoutePlanResult {
  distanceKm?: number;
  estimatedMinutes?: number;
  geometryGeoJson?: GeoLineString | null;
  fallbackUsed?: boolean;
  notes?: string[];
  warnings?: string[];
  excludedRoads?: Array<{ name?: string; hazardStatus?: string }>;
  route?: RouteRecord;
}

export interface AutonomyCheck {
  id?: string;
  name?: string;
  label?: string;
  passed: boolean;
  detail?: string;
}

export interface AutonomyDecision {
  allowed?: boolean;
  autoExecute?: boolean;
  requiresApproval?: boolean;
  mode?: string;
  riskTier?: string;
  summary?: string;
  reasons?: string[];
  checks?: AutonomyCheck[];
}

export interface AgentExecutionRecord {
  id: string;
  workflowId?: string;
  agentName: string;
  status: string;
  providerUsed?: string | null;
  modelUsed?: string | null;
  latencyMs?: number | null;
  retryCount?: number;
  fallbackUsed?: boolean;
  fallbackReason?: string | null;
  outputSummary?: string | null;
  inputPayload?: ApiRecord;
  outputPayload?: ApiRecord;
  createdAt?: string;
}

export interface WorkflowRunRecord {
  id: string;
  incidentId?: string;
  status: string;
  currentState?: string;
  stepCount?: number;
  maxSteps?: number;
  triggerType?: string;
  aiUnavailable?: boolean;
  startedAt: string;
  createdAt?: string;
  completedAt?: string | null;
  executions?: AgentExecutionRecord[];
  incident?: { id: string; code: string; title: string; isSimulated?: boolean };
}

export interface AllocationEntry {
  itemName?: string;
  sku?: string;
  quantity?: number;
  unit?: string;
  zoneName?: string;
  warehouseName?: string;
  category?: string;
}

export interface VehicleAssignmentEntry {
  registrationNo?: string;
  vehicleType?: string;
  zoneName?: string;
  assignedWeightKg?: number;
  maxWeightKg?: number;
  utilizationPct?: number;
}

export interface UnmetNeedEntry {
  category?: string;
  itemName?: string;
  zoneName?: string;
  shortfall?: number;
  unmetQuantity?: number;
  unit?: string;
  reason?: string;
}

export interface ExcludedResourceEntry {
  name?: string;
  sku?: string;
  status?: string;
  reason?: string;
}

export interface ReliefPlanRecord {
  id: string;
  code: string;
  incidentId?: string;
  status: string;
  optimizationStatus?: string;
  planningPeriodDays?: number;
  totalEstimatedCost?: number;
  aiExplanation?: string | null;
  createdAt?: string;
  incident?: { id: string; code: string; title: string; isSimulated?: boolean };
  supervisorSummary?: {
    autonomyDecision?: AutonomyDecision;
    allocations?: AllocationEntry[];
    assignedVehicles?: VehicleAssignmentEntry[];
    unmetNeeds?: UnmetNeedEntry[];
    excludedResources?: ExcludedResourceEntry[];
  };
  allocations?: AllocationEntry[];
  allocatedResources?: AllocationEntry[];
  vehicleAssignments?: VehicleAssignmentEntry[];
  unmetDemand?: UnmetNeedEntry[];
  excludedRoads?: Array<{ name?: string; hazardStatus?: string; reason?: string }>;
  ragCitations?: RagCitation[];
}

export interface ApprovalRecord {
  id: string;
  status: string;
  riskTier?: string;
  requestedAction?: string;
  reason?: string;
  aiRecommendation?: string;
  expiresAt: string;
  createdAt?: string;
  decidedAt?: string | null;
  reliefPlan?: ReliefPlanRecord;
  incident?: { id: string; code: string; title: string; isSimulated?: boolean };
}

export interface ReliefOrderItemRecord {
  id?: string;
  sku?: string;
  itemName?: string;
  quantity: number;
  unit?: string;
  inventoryItem?: { name: string; sku: string };
}

export interface ReliefOrderRecord {
  id: string;
  orderNumber?: string;
  orderCode: string;
  status: string;
  totalWeightKg?: number;
  createdAt?: string;
  incident?: { id: string; code: string; title: string };
  warehouse?: { id?: string; name: string };
  affectedZone?: { id?: string; name: string };
  items?: ReliefOrderItemRecord[];
}

export interface DeliveryEventRecord {
  id: string;
  eventType?: string;
  status?: string;
  notes?: string | null;
  createdAt?: string;
  recordedAt: string;
}

export interface DeliveryRecord {
  id: string;
  status: string;
  trackingCode?: string;
  etaMinutes?: number | null;
  proofImageUrl?: string | null;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  vehicle?: { registrationNo: string; name?: string };
  driver?: { fullName: string };
  reliefOrder?: {
    id: string;
    orderNumber?: string;
    affectedZone?: { id?: string; name: string };
  };
  events?: DeliveryEventRecord[];
}

export interface KnowledgeChunkRecord {
  id: string;
  chunkIndex: number;
  content: string;
  tokenCount?: number;
  tokenEstimate?: number;
  pageNumber?: number | null;
  sectionTitle?: string | null;
}

export interface KnowledgeDocumentRecord {
  id: string;
  code: string;
  title: string;
  category: string;
  accessScope?: string[];
  disasterType?: string | string[] | null;
  geographicRegion?: string | null;
  source?: string | null;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes: number;
  version?: number;
  embeddingModel?: string | null;
  ingestionStatus: string;
  errorMessage?: string | null;
  chunkCount?: number;
  createdAt?: string;
  chunks?: KnowledgeChunkRecord[];
}

export interface KnowledgeIngestionStatus {
  totalDocuments?: number;
  readyDocuments?: number;
  pendingDocuments?: number;
  failedDocuments?: number;
  totalChunks?: number;
  byStatus?: Record<string, number>;
}

export interface RagCitation {
  documentId?: string;
  title?: string;
  category?: string;
  score?: number;
  excerpt?: string;
  sectionTitle?: string | null;
}

export interface RagQueryResponse {
  answer: string;
  intent?: string;
  provider?: string | null;
  model?: string | null;
  latencyMs?: number;
  citations?: RagCitation[];
  evidenceFound?: boolean;
  missingInformation?: string[];
  uncertainty?: string;
  recommendations: string[];
  factsFromOperationalDb: string[];
  operationalContext?: { activeIncidentCount?: number; activeRoadHazards?: unknown[]; [key: string]: unknown };
  providerUsed?: string | null;
  modelUsed?: string | null;
  fallbackUsed?: boolean;
  fallbackReason?: string | null;
  aiUnavailable?: boolean;
  disclaimer?: string;
}

export interface RagHealthStatus {
  status?: string;
  embeddingProvider?: string;
  dimensions?: number;
  aiServiceReachable?: boolean;
  documentsReady?: number;
  indexedDocuments?: number;
  indexedChunks?: number;
}

export interface AgentProviderHealth {
  name?: string;
  provider?: string;
  defaultModel?: string;
  configured?: boolean;
  optional?: boolean;
  circuitState?: string;
  circuitBreaker?: { state?: string; failures?: number; cooldownRemainingSeconds?: number };
  usageToday?: { requestsToday?: number; successesToday?: number; failuresToday?: number };
  failures?: number;
  lastError?: { category?: string; message?: string } | null;
}

export interface AgentHealthResponse {
  status?: string;
  aiServiceReachable?: boolean;
  aiServiceOnline?: boolean;
  error?: string | null;
  totalRequestsToday?: number;
  dailyBudget?: number;
  priorityOrder?: string[];
  startupWarnings?: Array<{ category?: string; message?: string }>;
  providers?: AgentProviderHealth[];
}

export interface AnalyticsSummary {
  totalIncidents?: number;
  activeIncidents?: number;
  totalPlans?: number;
  pendingApprovals?: number;
  executionsByAgent?: Array<{
    agentName: string;
    status?: string;
    count?: number;
    _count?: { id?: number; _all?: number };
    _avg?: { latencyMs?: number | null };
  }>;
  recentPlans?: ReliefPlanRecord[];
}

export interface AuditLogRecord {
  id: string;
  action: string;
  resourceType?: string;
  resourceId?: string | null;
  actorRole?: string | null;
  actor?: { email?: string; fullName?: string } | null;
  correlationId?: string | null;
  createdAt: string;
  metadata?: ApiRecord;
}

export interface UserAccountRecord {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  role?: { name: string };
  createdAt?: string;
}
