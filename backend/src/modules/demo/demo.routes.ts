import { Router, Request, Response, NextFunction } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { prisma } from '../../config/prisma';
import { sendSuccess } from '../../common/response';
import { seedDatabase } from './seed-scenario';
import { auditLogsService } from '../audit-logs/audit-logs.service';

const router = Router();
router.use(authenticate);

router.post(
  '/reset',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await seedDatabase(prisma, { resetDemoOnly: true });
      await auditLogsService.record({
        actorId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'DEMO_SCENARIO_RESET',
        resourceType: 'System',
        correlationId: req.correlationId,
        afterState: summary,
      });
      sendSuccess(req, res, {
        reset: true,
        disclaimer: 'Simulated Hyderabad flood demonstration scenario reset.',
        ...summary,
      });
    } catch (err) {
      next(err);
    }
  }
);

export const demoRoutes = router;
