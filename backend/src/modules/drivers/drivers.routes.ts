import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { driversController } from './drivers.controller';

const router = Router();
router.use(authenticate);
router.get('/', driversController.list);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.LOGISTICS_MANAGER),
  driversController.create
);

export const driversRoutes = router;
