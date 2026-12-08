import { Request, Response, NextFunction } from 'express';
import { SupplyCategory } from '@prisma/client';
import { paramId, sendSuccess } from '../../common/response';
import { inventoryService } from './inventory.service';
import { adjustStockSchema, upsertInventorySchema } from './inventory.validation';

export const inventoryController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId : undefined;
      const category = typeof req.query.category === 'string' ? (req.query.category as SupplyCategory) : undefined;
      const items = await inventoryService.list({ warehouseId, category });
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = upsertInventorySchema.parse(req.body);
      const created = await inventoryService.create(payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },

  async adjust(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = adjustStockSchema.parse(req.body);
      const updated = await inventoryService.adjustStock(paramId(req.params.id), payload.delta, payload.reason, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, updated);
    } catch (err) {
      next(err);
    }
  },

  async releaseExpired(req: Request, res: Response, next: NextFunction) {
    try {
      const releasedCount = await inventoryService.releaseExpired();
      sendSuccess(req, res, { releasedCount });
    } catch (err) {
      next(err);
    }
  },
};
