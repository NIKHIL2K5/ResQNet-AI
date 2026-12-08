import { Request, Response, NextFunction } from 'express';
import { paramId, parsePagination, sendSuccess } from '../../common/response';
import { usersService } from './users.service';
import { updateUserRoleSchema } from './users.validation';

export const usersController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { page, limit, skip } = parsePagination(req.query);
      const { items, total } = await usersService.list(skip, limit);
      sendSuccess(req, res, items, 200, { page, limit, total, totalPages: Math.ceil(total / limit) });
    } catch (err) {
      next(err);
    }
  },

  async updateRole(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = updateUserRoleSchema.parse(req.body);
      const updated = await usersService.updateRole(paramId(req.params.id), payload, {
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
