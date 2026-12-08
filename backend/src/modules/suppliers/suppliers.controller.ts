import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/response';
import { suppliersService } from './suppliers.service';
import { createSupplierSchema } from './suppliers.validation';

export const suppliersController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await suppliersService.list();
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createSupplierSchema.parse(req.body);
      const created = await suppliersService.create(payload);
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },
};
