import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/response';
import { assessmentsService } from './assessments.service';
import { runAssessmentSchema } from './assessments.validation';

export const assessmentsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const incidentId = typeof req.query.incidentId === 'string' ? req.query.incidentId : undefined;
      const items = await assessmentsService.list(incidentId);
      sendSuccess(req, res, items);
    } catch (err) {
      next(err);
    }
  },

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = runAssessmentSchema.parse(req.body);
      const result = await assessmentsService.runDeterministicAssessment(payload, {
        userId: req.user!.userId,
        role: req.user!.role,
        correlationId: req.correlationId,
      });
      sendSuccess(req, res, result, 201);
    } catch (err) {
      next(err);
    }
  },
};
