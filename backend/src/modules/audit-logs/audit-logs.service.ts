import { auditLogsRepository } from './audit-logs.repository';
import { AuditLogFilter, CreateAuditLogInput } from './audit-logs.types';

export const auditLogsService = {
  async record(input: CreateAuditLogInput) {
    return auditLogsRepository.create(input);
  },

  async list(filter: AuditLogFilter) {
    return auditLogsRepository.findMany(filter);
  },
};
