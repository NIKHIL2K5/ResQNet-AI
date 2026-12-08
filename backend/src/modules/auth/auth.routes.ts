import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { authRateLimiter } from '../../middleware/rate-limit';
import { authController } from './auth.controller';
import { env } from '../../config/env';
import { ForbiddenError } from '../../common/errors';

const router = Router();

router.post('/login', authRateLimiter, authController.login);
router.post('/register', authRateLimiter, (req, res, next) => {
  if (!env.ENABLE_PUBLIC_REGISTRATION) return next(new ForbiddenError('Public account registration is disabled. Contact your administrator.'));
  return authController.register(req, res, next);
});
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);

export const authRoutes = router;
