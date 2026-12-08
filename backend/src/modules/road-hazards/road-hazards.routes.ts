import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { roadHazardsController } from './road-hazards.controller';

const router = Router();
router.use(authenticate);
router.get('/', roadHazardsController.list);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR),
  roadHazardsController.create
);
router.patch(
  '/:id/status',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR),
  roadHazardsController.updateStatus
);

export const roadHazardsRoutes = router;
