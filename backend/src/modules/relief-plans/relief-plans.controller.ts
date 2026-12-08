import { Request, Response, NextFunction } from 'express';
import { paramId, sendSuccess } from '../../common/response';
import { reliefPlansService } from './relief-plans.service';
import { generateReliefPlanSchema } from './relief-plans.validation';

export const reliefPlansController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const incidentId = typeof req.query.incidentId === 'string' ? req.query.incidentId : undefined;
      const items = await reliefPlansService.list(incidentId);
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await reliefPlansService.getById(paramId(req.params.id));
      sendSuccess(req, res, item);
    } catch (err) {
      next(err);
    }
  },

  async generate(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = generateReliefPlanSchema.parse(req.body);
      const plan = await reliefPlansService.generatePlan(payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, plan, 201);
    } catch (err) {
      next(err);
    }
  },
};
