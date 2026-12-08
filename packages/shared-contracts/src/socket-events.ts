export const SOCKET_EVENTS = {
  INCIDENT_CREATED: 'incident.created',
  INCIDENT_UPDATED: 'incident.updated',
  ASSESSMENT_COMPLETED: 'assessment.completed',
  AGENT_STARTED: 'agent.started',
  AGENT_COMPLETED: 'agent.completed',
  AGENT_FAILED: 'agent.failed',
  WORKFLOW_UPDATED: 'workflow.updated',
  PLAN_GENERATED: 'plan.generated',
  APPROVAL_REQUIRED: 'approval.required',
  APPROVAL_COMPLETED: 'approval.completed',
  INVENTORY_UPDATED: 'inventory.updated',
  VEHICLE_LOCATION_UPDATED: 'vehicle.location.updated',
  DELIVERY_CREATED: 'delivery.created',
  DELIVERY_UPDATED: 'delivery.updated',
  DELIVERY_COMPLETED: 'delivery.completed',
  NOTIFICATION_CREATED: 'notification.created',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export interface SocketEnvelope<T = unknown> {
  event: SocketEventName;
  incidentId?: string;
  correlationId?: string;
  persistedAt: string;
  isSimulated: boolean;
  payload: T;
}
