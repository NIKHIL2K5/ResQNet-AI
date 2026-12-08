import { Request, Response, NextFunction } from 'express';
import { paramId, parsePagination, sendSuccess } from '../../common/response';
import { incidentsService } from './incidents.service';
import {
  createIncidentSchema,
  listIncidentsQuerySchema,
  updateIncidentStatusSchema,
} from './incidents.validation';

export const incidentsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const q = listIncidentsQuerySchema.parse(req.query);
      const { page, limit, skip } = parsePagination(req.query);
      const { items, total } = await incidentsService.list({
        status: q.status,
        severity: q.severity,
        isSimulated: q.isSimulated === undefined ? undefined : q.isSimulated === 'true',
        search: q.search,
        skip,
        take: limit,
      });
      sendSuccess(req, res, items, 200, {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      });
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await incidentsService.getById(paramId(req.params.id));
      sendSuccess(req, res, item);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createIncidentSchema.parse(req.body);
      const created = await incidentsService.create(payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },

  async confirm(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await incidentsService.confirm(paramId(req.params.id), {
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
      const payload = updateIncidentStatusSchema.parse(req.body);
      const updated = await incidentsService.updateStatus(
        paramId(req.params.id),
        payload.status,
        payload.severity,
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

  async ragGuidance(req: Request, res: Response, next: NextFunction) {
    try {
      const guidance = await incidentsService.getRagGuidance(paramId(req.params.id), {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, guidance);
    } catch (err) {
      next(err);
    }
  },
};
