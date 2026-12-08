import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { fleetController } from './fleet.controller';

const router = Router();
router.use(authenticate);
router.get('/', fleetController.list);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.LOGISTICS_MANAGER),
  fleetController.create
);
router.patch(
  '/:id/telemetry',
  requireRole(RoleName.SUPER_ADMIN, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR),
  fleetController.updateTelemetry
);
router.patch(
  '/:id/status',
  requireRole(RoleName.SUPER_ADMIN, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR),
  fleetController.updateStatus
);

export const fleetRoutes = router;
