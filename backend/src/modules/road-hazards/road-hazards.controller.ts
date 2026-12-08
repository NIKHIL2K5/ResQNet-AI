import { Request, Response, NextFunction } from 'express';
import { paramId, sendSuccess } from '../../common/response';
import { roadHazardsService } from './road-hazards.service';
import { createRoadHazardSchema, updateRoadHazardStatusSchema } from './road-hazards.validation';

export const roadHazardsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await roadHazardsService.list();
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createRoadHazardSchema.parse(req.body);
      const created = await roadHazardsService.create(payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = updateRoadHazardStatusSchema.parse(req.body);
      const updated = await roadHazardsService.updateStatus(
        paramId(req.params.id),
        payload.hazardStatus,
        payload.severity,
        payload.verificationStatus,
        {
          userId: req.user!.userId,
          role: req.user!.role,
          correlationId: req.correlationId,
        }
      );
      sendSuccess(req, res, updated);
    } catch (err) {
      next(err);
    }
  },
};
