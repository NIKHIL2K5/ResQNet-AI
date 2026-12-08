import { Request, Response, NextFunction } from 'express';
import { paramId, parsePagination, sendSuccess } from '../../common/response';
import { notificationsService } from './notifications.service';
import { createNotificationSchema } from './notifications.validation';

export const notificationsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { page, limit, skip } = parsePagination(req.query);
      const data = await notificationsService.listForUser(req.user!.userId, skip, limit);
      sendSuccess(req, res, data, 200, {
        page,
        limit,
        total: data.total,
        totalPages: Math.ceil(data.total / limit),
      });
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createNotificationSchema.parse(req.body);
      const created = await notificationsService.createAndPublish(payload, req.correlationId);
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },

  async markRead(req: Request, res: Response, next: NextFunction) {
    try {
      await notificationsService.markRead(paramId(req.params.id), req.user!.userId);
      sendSuccess(req, res, { updated: true });
    } catch (err) {
      next(err);
    }
  },
};
