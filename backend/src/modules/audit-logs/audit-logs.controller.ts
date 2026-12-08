import { Request, Response, NextFunction } from 'express';
import { parsePagination, sendSuccess } from '../../common/response';
import { auditLogsService } from './audit-logs.service';
import { listAuditLogsQuerySchema } from './audit-logs.validation';

export const auditLogsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listAuditLogsQuerySchema.parse(req.query);
      const { page, limit, skip } = parsePagination(req.query);
      const { items, total } = await auditLogsService.list({
        resourceType: query.resourceType,
        action: query.action,
        actorId: query.actorId,
        skip,
        take: limit,
      });
      sendSuccess(req, res, items, 200, {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      });
    } catch (err) {
      next(err);
    }
  },
};
