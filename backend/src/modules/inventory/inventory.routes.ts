import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { inventoryController } from './inventory.controller';

const router = Router();
router.use(authenticate);
router.get('/', inventoryController.list);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.WAREHOUSE_MANAGER, RoleName.LOGISTICS_MANAGER),
  inventoryController.create
);
router.patch(
  '/:id/adjust',
  requireRole(RoleName.SUPER_ADMIN, RoleName.WAREHOUSE_MANAGER),
  inventoryController.adjust
);
router.post(
  '/release-expired',
  requireRole(RoleName.SUPER_ADMIN, RoleName.WAREHOUSE_MANAGER, RoleName.LOGISTICS_MANAGER),
  inventoryController.releaseExpired
);

export const inventoryRoutes = router;
