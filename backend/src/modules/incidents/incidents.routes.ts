import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { incidentsController } from './incidents.controller';

const router = Router();
router.use(authenticate);

router.get('/', incidentsController.list);
router.get('/:id', incidentsController.getById);
router.get('/:id/rag-guidance', incidentsController.ragGuidance);
router.post(
  '/',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.FIELD_OPERATOR),
  incidentsController.create
);
router.post(
  '/:id/confirm',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR),
  incidentsController.confirm
);
router.patch(
  '/:id/status',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR),
  incidentsController.updateStatus
);

export const incidentsRoutes = router;
