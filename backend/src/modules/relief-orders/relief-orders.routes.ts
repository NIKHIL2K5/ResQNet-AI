import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { reliefOrdersController } from './relief-orders.controller';

const router = Router();
router.use(authenticate);
router.get('/', reliefOrdersController.list);
router.get('/:id', reliefOrdersController.getById);
router.post(
  '/:id/cancel',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  reliefOrdersController.cancel
);

export const reliefOrdersRoutes = router;
