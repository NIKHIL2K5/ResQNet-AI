import { Request, Response, NextFunction } from 'express';
import { paramId, sendSuccess } from '../../common/response';
import { reliefOrdersService } from './relief-orders.service';
import { cancelOrderSchema } from './relief-orders.validation';

export const reliefOrdersController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const incidentId = typeof req.query.incidentId === 'string' ? req.query.incidentId : undefined;
      const items = await reliefOrdersService.list(incidentId);
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await reliefOrdersService.getById(paramId(req.params.id));
      sendSuccess(req, res, item);
    } catch (err) {
      next(err);
    }
  },

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = cancelOrderSchema.parse(req.body);
      const updated = await reliefOrdersService.cancel(paramId(req.params.id), payload.reason, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, updated);
    } catch (err) {
      next(err);
    }
  },
};
