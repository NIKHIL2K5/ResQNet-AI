import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { reliefPlansController } from './relief-plans.controller';

const router = Router();
router.use(authenticate);
router.get('/', reliefPlansController.list);
router.get('/:id', reliefPlansController.getById);
router.post(
  '/generate',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  reliefPlansController.generate
);

export const reliefPlansRoutes = router;
