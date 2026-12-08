import { describe, it, expect } from 'vitest';
import { PAGE_ROLES, ACTION_ROLES, hasRole } from '../src/lib/rbac';

describe('Frontend Contract, Routes & Role-Based Page Visibility', () => {
  it('defines role mappings for all protected screens', () => {
    expect(Object.keys(PAGE_ROLES).length).toBeGreaterThanOrEqual(21);
    expect(PAGE_ROLES['/knowledge']).toBeDefined();
    expect(PAGE_ROLES['/assistant']).toBeDefined();
    expect(hasRole('VIEWER', ACTION_ROLES.uploadKnowledge)).toBe(false);
    expect(hasRole('WAREHOUSE_MANAGER', ACTION_ROLES.uploadKnowledge)).toBe(true);
    expect(hasRole('WAREHOUSE_MANAGER', ACTION_ROLES.deleteKnowledge)).toBe(false);
    expect(hasRole('EMERGENCY_COORDINATOR', ACTION_ROLES.deleteKnowledge)).toBe(true);
  });

  it('restricts pages strictly according to user role', () => {
    // VIEWER cannot access Approval Center, AI Command, Provider Health, Audit Logs, or Settings
    expect(hasRole('VIEWER', PAGE_ROLES['/'])).toBe(true);
    expect(hasRole('VIEWER', PAGE_ROLES['/approvals'])).toBe(false);
    expect(hasRole('VIEWER', PAGE_ROLES['/ai-command'])).toBe(false);
    expect(hasRole('VIEWER', PAGE_ROLES['/provider-health'])).toBe(false);
    expect(hasRole('VIEWER', PAGE_ROLES['/audit-logs'])).toBe(false);
    expect(hasRole('VIEWER', PAGE_ROLES['/settings'])).toBe(false);

    // WAREHOUSE_MANAGER sees Inventory, Warehouses, Suppliers, Relief Orders — not Fleet or Approvals
    expect(hasRole('WAREHOUSE_MANAGER', PAGE_ROLES['/inventory'])).toBe(true);
    expect(hasRole('WAREHOUSE_MANAGER', PAGE_ROLES['/warehouses'])).toBe(true);
    expect(hasRole('WAREHOUSE_MANAGER', PAGE_ROLES['/suppliers'])).toBe(true);
    expect(hasRole('WAREHOUSE_MANAGER', PAGE_ROLES['/fleet'])).toBe(false);
    expect(hasRole('WAREHOUSE_MANAGER', PAGE_ROLES['/approvals'])).toBe(false);
    expect(hasRole('WAREHOUSE_MANAGER', ACTION_ROLES.adjustInventory)).toBe(true);

    // FIELD_OPERATOR sees Deliveries, Fleet, Routes, Incidents — not Approvals, Suppliers, or Audit Logs
    expect(hasRole('FIELD_OPERATOR', PAGE_ROLES['/deliveries'])).toBe(true);
    expect(hasRole('FIELD_OPERATOR', PAGE_ROLES['/routes'])).toBe(true);
    expect(hasRole('FIELD_OPERATOR', PAGE_ROLES['/approvals'])).toBe(false);
    expect(hasRole('FIELD_OPERATOR', PAGE_ROLES['/suppliers'])).toBe(false);
    expect(hasRole('FIELD_OPERATOR', ACTION_ROLES.updateDelivery)).toBe(true);

    // SUPER_ADMIN can access every page and action
    for (const allowed of Object.values(PAGE_ROLES)) {
      expect(hasRole('SUPER_ADMIN', allowed)).toBe(true);
    }
  });
});
