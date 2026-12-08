import { Request, Response, NextFunction } from 'express';
import { DeliveryStatus } from '@prisma/client';
import { paramId, sendSuccess } from '../../common/response';
import { deliveriesService } from './deliveries.service';
import { updateDeliveryStatusSchema } from './deliveries.validation';

export const deliveriesController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const status = typeof req.query.status === 'string' ? (req.query.status as DeliveryStatus) : undefined;
      const items = await deliveriesService.list(status);
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await deliveriesService.getById(paramId(req.params.id));
      sendSuccess(req, res, item);
    } catch (err) {
      next(err);
    }
  },

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = updateDeliveryStatusSchema.parse(req.body);
      const updated = await deliveriesService.updateStatus(paramId(req.params.id), payload, {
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
