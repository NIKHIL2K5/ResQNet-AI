import { RoleName } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../common/response';
import { ragService } from './rag.service';
import { ragQuerySchema, ragRetrieveSchema } from './rag.validation';

export const ragController = {
  async publicQuery(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = ragQuerySchema.parse(req.body);
      const result = await ragService.queryWithCitations(
        { ...parsed, module: 'public_assistant', incidentId: undefined, topK: Math.min(parsed.topK ?? 5, 5) },
        { role: RoleName.VIEWER, correlationId: req.correlationId }
      );
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },

  async query(req: Request, res: Response, next: NextFunction) {
    try {
      const input = ragQuerySchema.parse(req.body);
      const result = await ragService.queryWithCitations(input, {
        userId: req.user?.userId,
        role: req.user!.role as RoleName,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },

  async retrieve(req: Request, res: Response, next: NextFunction) {
    try {
      const input = ragRetrieveSchema.parse(req.body);
      const result = await ragService.retrieveChunks(input, {
        userId: req.user?.userId,
        role: req.user!.role as RoleName,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },

  async internalRetrieve(req: Request, res: Response, next: NextFunction) {
    try {
      const input = ragRetrieveSchema.parse(req.body);
      const role = (req.body.actorRole as RoleName) || RoleName.EMERGENCY_COORDINATOR;
      const result = await ragService.retrieveChunks(input, {
        role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },

  async logs(req: Request, res: Response, next: NextFunction) {
    try {
      const limit = Math.min(Number(req.query.limit ?? 50), 150);
      const moduleFilter = typeof req.query.module === 'string' ? req.query.module : undefined;
      const logs = await ragService.getLogs(limit, moduleFilter);
      sendSuccess(req, res, logs);
    } catch (err) {
      next(err);
    }
  },

  async health(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ragService.getHealth();
      sendSuccess(req, res, data);
    } catch (err) {
      next(err);
    }
  },
};
