export type RoleName =
  | 'SUPER_ADMIN'
  | 'EMERGENCY_COORDINATOR'
  | 'LOGISTICS_MANAGER'
  | 'WAREHOUSE_MANAGER'
  | 'FIELD_OPERATOR'
  | 'VIEWER';

export const ALL_ROLES: RoleName[] = [
  'SUPER_ADMIN',
  'EMERGENCY_COORDINATOR',
  'LOGISTICS_MANAGER',
  'WAREHOUSE_MANAGER',
  'FIELD_OPERATOR',
  'VIEWER',
];

export const PAGE_ROLES: Record<string, RoleName[]> = {
  '/': ALL_ROLES,
  '/map': ALL_ROLES,
  '/incidents': ALL_ROLES,
  '/incidents/:id': ALL_ROLES,
  '/approvals': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'],
  '/inventory': ['SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'LOGISTICS_MANAGER', 'EMERGENCY_COORDINATOR', 'VIEWER'],
  '/warehouses': ['SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'LOGISTICS_MANAGER', 'VIEWER'],
  '/suppliers': ['SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'LOGISTICS_MANAGER'],
  '/fleet': ['SUPER_ADMIN', 'LOGISTICS_MANAGER', 'FIELD_OPERATOR', 'VIEWER'],
  '/routes': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'FIELD_OPERATOR', 'VIEWER'],
  '/relief-plans': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'VIEWER'],
  '/relief-orders': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'WAREHOUSE_MANAGER'],
  '/deliveries': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'FIELD_OPERATOR', 'VIEWER'],
  '/ai-command': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'],
  '/ai-command/executions/:id': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'],
  '/provider-health': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'],
  '/knowledge': ALL_ROLES,
  '/assistant': ALL_ROLES,
  '/analytics': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'WAREHOUSE_MANAGER', 'VIEWER'],
  '/audit-logs': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'],
  '/settings': ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR'],
};

export function hasRole(userRole: string | undefined, allowed: RoleName[]): boolean {
  if (!userRole) return false;
  if (userRole === 'SUPER_ADMIN') return true;
  return allowed.includes(userRole as RoleName);
}

export const ACTION_ROLES = {
  reportIncident: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'FIELD_OPERATOR'] as RoleName[],
  confirmIncident: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR'] as RoleName[],
  runAssessment: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR'] as RoleName[],
  generatePlan: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'] as RoleName[],
  decideApproval: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'] as RoleName[],
  adjustInventory: ['SUPER_ADMIN', 'WAREHOUSE_MANAGER'] as RoleName[],
  toggleWarehouse: ['SUPER_ADMIN', 'WAREHOUSE_MANAGER'] as RoleName[],
  updateFleetStatus: ['SUPER_ADMIN', 'LOGISTICS_MANAGER', 'FIELD_OPERATOR'] as RoleName[],
  planRoute: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'] as RoleName[],
  toggleRoadHazard: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'FIELD_OPERATOR'] as RoleName[],
  cancelOrder: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER'] as RoleName[],
  updateDelivery: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'FIELD_OPERATOR'] as RoleName[],
  uploadKnowledge: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'WAREHOUSE_MANAGER'] as RoleName[],
  deleteKnowledge: ['SUPER_ADMIN', 'EMERGENCY_COORDINATOR'] as RoleName[],
};
