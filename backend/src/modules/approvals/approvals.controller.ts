import { Request, Response, NextFunction } from 'express';
import { ApprovalStatus } from '@prisma/client';
import { paramId, sendSuccess } from '../../common/response';
import { approvalsService } from './approvals.service';
import { decideApprovalSchema } from './approvals.validation';

export const approvalsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const status = typeof req.query.status === 'string' ? (req.query.status as ApprovalStatus) : undefined;
      const items = await approvalsService.list(status);
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await approvalsService.getById(paramId(req.params.id));
      sendSuccess(req, res, item);
    } catch (err) {
      next(err);
    }
  },

  async decide(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = decideApprovalSchema.parse(req.body);
      const result = await approvalsService.decide(paramId(req.params.id), payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },
};
