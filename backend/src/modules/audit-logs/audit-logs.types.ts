export interface CreateAuditLogInput {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  correlationId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
  metadata?: Record<string, unknown>;
}

export interface AuditLogFilter {
  resourceType?: string;
  action?: string;
  actorId?: string;
  skip: number;
  take: number;
}
