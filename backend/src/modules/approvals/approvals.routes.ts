import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { approvalsController } from './approvals.controller';

const router = Router();
router.use(authenticate);
router.get('/', approvalsController.list);
router.get('/:id', approvalsController.getById);
router.post(
  '/:id/decide',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  approvalsController.decide
);

export const approvalsRoutes = router;
