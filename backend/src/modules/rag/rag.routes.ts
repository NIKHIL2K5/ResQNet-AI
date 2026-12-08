import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, authenticateInternalService, requireRole } from '../../middleware/auth';
import { ragController } from './rag.controller';

const router = Router();

// Internal service endpoint for ai-service -> backend retrieval if needed
router.post('/internal/retrieve', authenticateInternalService, ragController.internalRetrieve);

router.use(authenticate);

router.get('/health', ragController.health);
router.post('/query', ragController.query);
router.post('/retrieve', ragController.retrieve);
router.get(
  '/logs',
  requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR),
  ragController.logs
);

export const ragRoutes = router;
