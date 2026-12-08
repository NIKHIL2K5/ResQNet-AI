import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { affectedZonesController } from './affected-zones.controller';

const router = Router();
router.use(authenticate);
router.get('/', affectedZonesController.list);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR),
  affectedZonesController.create
);

export const affectedZonesRoutes = router;
