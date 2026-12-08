import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { knowledgeController } from './knowledge.controller';

const router = Router();
router.use(authenticate);

router.get('/ingestion-status', knowledgeController.ingestionStatus);
router.get('/documents', knowledgeController.list);
router.get('/documents/:id', knowledgeController.getById);
router.post(
  '/documents',
  requireRole(
    RoleName.SUPER_ADMIN,
    RoleName.EMERGENCY_COORDINATOR,
    RoleName.LOGISTICS_MANAGER,
    RoleName.WAREHOUSE_MANAGER
  ),
  knowledgeController.upload
);
router.post(
  '/documents/:id/reindex',
  requireRole(
    RoleName.SUPER_ADMIN,
    RoleName.EMERGENCY_COORDINATOR,
    RoleName.LOGISTICS_MANAGER,
    RoleName.WAREHOUSE_MANAGER
  ),
  knowledgeController.reindex
);
router.delete(
  '/documents/:id',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR),
  knowledgeController.remove
);

export const knowledgeRoutes = router;
