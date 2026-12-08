import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/response';
import { driversService } from './drivers.service';
import { createDriverSchema } from './drivers.validation';

export const driversController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await driversService.list();
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createDriverSchema.parse(req.body);
      const created = await driversService.create(payload);
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },
};
