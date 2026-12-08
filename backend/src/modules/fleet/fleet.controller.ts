import { Request, Response, NextFunction } from 'express';
import { paramId, sendSuccess } from '../../common/response';
import { fleetService } from './fleet.service';
import {
  createVehicleSchema,
  updateVehicleStatusSchema,
  updateVehicleTelemetrySchema,
} from './fleet.validation';

export const fleetController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await fleetService.list();
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createVehicleSchema.parse(req.body);
      const created = await fleetService.create(payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },

  async updateTelemetry(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = updateVehicleTelemetrySchema.parse(req.body);
      const updated = await fleetService.updateTelemetry(paramId(req.params.id), payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, updated);
    } catch (err) {
      next(err);
    }
  },

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = updateVehicleStatusSchema.parse(req.body);
      const updated = await fleetService.updateStatus(paramId(req.params.id), payload.status, {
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
