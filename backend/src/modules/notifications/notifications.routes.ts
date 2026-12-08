import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { notificationsController } from './notifications.controller';

const router = Router();
router.use(authenticate);

router.get('/', notificationsController.list);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  notificationsController.create
);
router.patch('/:id/read', notificationsController.markRead);

export const notificationsRoutes = router;
