import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/response';
import { routesService } from './routes.service';
import { geocodeQuerySchema, planRouteSchema } from './routes.validation';

export const routesController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const reliefPlanId = typeof req.query.reliefPlanId === 'string' ? req.query.reliefPlanId : undefined;
      const items = await routesService.list(reliefPlanId);
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async plan(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = planRouteSchema.parse(req.body);
      const result = await routesService.planRoute(payload);
      sendSuccess(req, res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async geocode(req: Request, res: Response, next: NextFunction) {
    try {
      const { q } = geocodeQuerySchema.parse(req.query);
      const result = await routesService.geocode(q);
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },
};
