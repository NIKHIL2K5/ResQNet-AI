import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { deliveriesController } from './deliveries.controller';

const router = Router();
router.use(authenticate);
router.get('/', deliveriesController.list);
router.get('/:id', deliveriesController.getById);
router.patch(
  '/:id/status',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR),
  deliveriesController.updateStatus
);

export const deliveriesRoutes = router;
