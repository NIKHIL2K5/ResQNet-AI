import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../../middleware/auth';
import { prisma } from '../../config/prisma';
import { sendSuccess } from '../../common/response';

const router = Router();
router.use(authenticate);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [incidentsBySeverity, executionsByAgent, deliveriesByStatus, plans] = await Promise.all([
      prisma.incident.groupBy({ by: ['severity'], _count: { id: true } }),
      prisma.agentExecution.groupBy({
        by: ['agentName', 'status'],
        _count: { id: true },
        _avg: { latencyMs: true },
      }),
      prisma.delivery.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.reliefPlan.findMany({
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          code: true,
          optimizationStatus: true,
          status: true,
          unmetDemand: true,
          createdAt: true,
        },
      }),
    ]);

    const [providerStats, ragStats, totalIndexedDocs] = await Promise.all([
      prisma.agentExecution.groupBy({
        by: ['providerUsed', 'fallbackUsed'],
        _count: { id: true },
        _avg: { latencyMs: true },
      }),
      prisma.retrievalLog.groupBy({
        by: ['module', 'fallbackUsed'],
        _count: { id: true },
        _avg: { latencyMs: true, citationCount: true, topScore: true },
      }),
      prisma.knowledgeDocument.count({
        where: { deletedAt: null, isLatestVersion: true, ingestionStatus: 'INDEXED' },
      }),
    ]);

    sendSuccess(req, res, {
      incidentsBySeverity,
      executionsByAgent,
      deliveriesByStatus,
      providerStats,
      ragMetrics: {
        indexedDocuments: totalIndexedDocs,
        retrievalsByModule: ragStats,
      },
      recentPlans: plans,
    });
  } catch (err) {
    next(err);
  }
});

export const analyticsRoutes = router;
