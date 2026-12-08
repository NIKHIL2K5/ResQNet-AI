import { Request, Response, NextFunction } from 'express';
import { RoleName } from '@prisma/client';
import { paramId, parsePagination, sendSuccess } from '../../common/response';
import { knowledgeService } from './knowledge.service';
import { listKnowledgeQuerySchema, uploadKnowledgeDocumentSchema } from './knowledge.validation';

export const knowledgeController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const q = listKnowledgeQuerySchema.parse(req.query);
      const { page, limit, skip } = parsePagination(req.query);
      const { items, total } = await knowledgeService.list({
        category: q.category,
        disasterType: q.disasterType,
        geographicRegion: q.geographicRegion,
        ingestionStatus: q.ingestionStatus,
        search: q.search,
        actorRole: req.user!.role as RoleName,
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
      const doc = await knowledgeService.getById(paramId(req.params.id), req.user!.role as RoleName);
      sendSuccess(req, res, doc);
    } catch (err) {
      next(err);
    }
  },

  async upload(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = uploadKnowledgeDocumentSchema.parse(req.body);
      const created = await knowledgeService.uploadAndIngest(payload, {
        userId: req.user!.userId,
        role: req.user!.role as RoleName,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, created, 201);
    } catch (err) {
      next(err);
    }
  },

  async reindex(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await knowledgeService.reindex(paramId(req.params.id), {
        userId: req.user!.userId,
        role: req.user!.role as RoleName,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, updated);
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      await knowledgeService.remove(paramId(req.params.id), {
        userId: req.user!.userId,
        role: req.user!.role as RoleName,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  },

  async ingestionStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const status = await knowledgeService.getIngestionStatus(req.user!.role as RoleName);
      sendSuccess(req, res, status);
    } catch (err) {
      next(err);
    }
  },
};
