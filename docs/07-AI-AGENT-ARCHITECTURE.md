# 07 — AI Agent Architecture & Workflow State Machine

ResQNet AI orchestrates 8 specialized agents through an explicit finite-state workflow (`ai-service/app/orchestrator/workflow_engine.py`):

```mermaid
stateDiagram-v2
  [*] --> INCIDENT_RECEIVED
  INCIDENT_RECEIVED --> INCIDENT_VALIDATED: MonitoringAgent
  INCIDENT_VALIDATED --> ASSESSMENT_COMPLETED: AssessmentAgent
  ASSESSMENT_COMPLETED --> RESOURCE_AND_FLEET_DISCOVERY: ResourceAgent + FleetAgent (Concurrent)
  RESOURCE_AND_FLEET_DISCOVERY --> ROUTE_VALIDATION: RouteAgent
  ROUTE_VALIDATION --> PLAN_GENERATION: CoordinationAgent
  PLAN_GENERATION --> POLICY_VALIDATION: SupervisorAgent (Deterministic Authority)
  POLICY_VALIDATION --> HUMAN_APPROVAL_PENDING: CommunicationAgent Draft
  HUMAN_APPROVAL_PENDING --> APPROVED: Human Coordinator Approves
  HUMAN_APPROVAL_PENDING --> REJECTED: Human Coordinator Rejects
  HUMAN_APPROVAL_PENDING --> REPLANNING_REQUIRED: Modification Requested
  APPROVED --> INVENTORY_RESERVED: Atomic Prisma Transaction
  INVENTORY_RESERVED --> DELIVERY_CREATED
  DELIVERY_CREATED --> DELIVERY_IN_PROGRESS
  DELIVERY_IN_PROGRESS --> DELIVERED
```

### Bounded Execution & Safety
- Maximum workflow steps (`MAX_STEPS = 12`) and timeout (`AI_MAX_WORKFLOW_SECONDS`) prevent infinite loops.
- Domain validation rejects hallucinated warehouse or vehicle IDs and replaces them via deterministic fallback.
- Every `AgentExecution` record is persisted to Neon PostgreSQL before Socket.IO broadcast.
