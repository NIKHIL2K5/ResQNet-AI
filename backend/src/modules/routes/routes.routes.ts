import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { routesController } from './routes.controller';

const router = Router();
router.use(authenticate);
router.get('/', routesController.list);
router.get('/geocode', routesController.geocode);
router.post(
  '/plan',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER),
  routesController.plan
);

export const routesRoutes = router;
