import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { suppliersController } from './suppliers.controller';

const router = Router();
router.use(authenticate);
router.get('/', suppliersController.list);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.LOGISTICS_MANAGER, RoleName.WAREHOUSE_MANAGER),
  suppliersController.create
);

export const suppliersRoutes = router;
