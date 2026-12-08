import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { auditLogsController } from './audit-logs.controller';

const router = Router();
router.use(authenticate);
router.get(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  auditLogsController.list
);

export const auditLogsRoutes = router;
