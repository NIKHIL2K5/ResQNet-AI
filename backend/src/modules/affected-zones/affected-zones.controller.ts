import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/response';
import { affectedZonesService } from './affected-zones.service';
import { createAffectedZoneSchema } from './affected-zones.validation';

export const affectedZonesController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const incidentId = typeof req.query.incidentId === 'string' ? req.query.incidentId : undefined;
      const items = await affectedZonesService.list(incidentId);
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createAffectedZoneSchema.parse(req.body);
      const created = await affectedZonesService.create(payload);
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },
};
