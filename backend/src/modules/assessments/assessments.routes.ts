import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { assessmentsController } from './assessments.controller';

const router = Router();
router.use(authenticate);
router.get('/', assessmentsController.list);
router.post(
  '/run',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR),
  assessmentsController.run
);

export const assessmentsRoutes = router;
