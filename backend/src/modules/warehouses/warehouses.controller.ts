import { Request, Response, NextFunction } from 'express';
import { paramId, sendSuccess } from '../../common/response';
import { warehousesService } from './warehouses.service';
import { createWarehouseSchema, toggleWarehouseAvailabilitySchema } from './warehouses.validation';

export const warehousesController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await warehousesService.list();
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await warehousesService.getById(paramId(req.params.id));
      sendSuccess(req, res, item);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createWarehouseSchema.parse(req.body);
      const created = await warehousesService.create(payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },

  async setAvailability(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = toggleWarehouseAvailabilitySchema.parse(req.body);
      const updated = await warehousesService.setAvailability(paramId(req.params.id), payload.isAvailable, {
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
