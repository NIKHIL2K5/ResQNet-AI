import { Router, Request, Response, NextFunction } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, authenticateInternalService, requireRole } from '../../middleware/auth';
import { prisma } from '../../config/prisma';
import { aiServiceClient } from '../../integrations/ai-client';
import { paramId, sendSuccess } from '../../common/response';

const router = Router();

// Publicly-authenticated health endpoint (sanitized — never exposes API keys)
router.get(
  '/health',
  authenticate,
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const health = await aiServiceClient.getProvidersHealth();
      sendSuccess(req, res, health.ok ? health.data : { aiServiceOnline: false, error: health.error });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/workflows',
  authenticate,
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    const incidentId = typeof req.query.incidentId === 'string' ? req.query.incidentId : undefined;
    const workflows = await prisma.agentWorkflow.findMany({
      where: incidentId ? { incidentId } : undefined,
      orderBy: { startedAt: 'desc' },
      take: 30,
      include: {
        incident: { select: { id: true, code: true, title: true, isSimulated: true } },
        executions: { orderBy: { startedAt: 'asc' } },
      },
    });
    sendSuccess(req, res, workflows);
  } catch (err) {
    next(err);
  }
});

router.get(
  '/executions/:id',
  authenticate,
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    const execution = await prisma.agentExecution.findUnique({
      where: { id: paramId(req.params.id) },
      include: {
        workflow: {
          include: {
            incident: { select: { id: true, code: true, title: true } },
          },
        },
      },
    });
    sendSuccess(req, res, execution);
  } catch (err) {
    next(err);
  }
});

// Dedicated internal service-to-service endpoint for AI service callbacks
router.post(
  '/internal/execution-callback',
  authenticateInternalService,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { workflowId, currentState } = req.body as { workflowId: string; currentState: string };
      if (workflowId && currentState) {
        await prisma.agentWorkflow.updateMany({
          where: { id: workflowId },
          data: { currentState: currentState as never },
        });
      }
      sendSuccess(req, res, { acknowledged: true });
    } catch (err) {
      next(err);
    }
  }
);

export const agentsRoutes = router;
