import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { warehousesController } from './warehouses.controller';

const router = Router();
router.use(authenticate);
router.get('/', warehousesController.list);
router.get('/:id', warehousesController.getById);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.WAREHOUSE_MANAGER, RoleName.LOGISTICS_MANAGER),
  warehousesController.create
);
router.patch(
  '/:id/availability',
  requireRole(RoleName.SUPER_ADMIN, RoleName.WAREHOUSE_MANAGER),
  warehousesController.setAvailability
);

export const warehousesRoutes = router;
