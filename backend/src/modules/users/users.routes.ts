import { Router } from 'express';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { usersController } from './users.controller';

const router = Router();
router.use(authenticate);

router.get('/', requireRole(RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR), usersController.list);
router.patch('/:id/role', requireRole(RoleName.SUPER_ADMIN), usersController.updateRole);

export const usersRoutes = router;
