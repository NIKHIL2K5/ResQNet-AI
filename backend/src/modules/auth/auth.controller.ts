import { Request, Response, NextFunction } from 'express';
import { env } from '../../config/env';
import { sendSuccess } from '../../common/response';
import { UnauthorizedError } from '../../common/errors';
import { authService } from './auth.service';
import { loginSchema, registerSchema } from './auth.validation';

function setAuthCookies(res: Response, tokens: { accessToken: string; refreshToken: string; csrfToken: string }) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie('resqnet_access', tokens.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 15 * 60 * 1000,
    path: '/',
  });
  res.cookie('resqnet_refresh', tokens.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  });
  res.cookie('resqnet_csrf', tokens.csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export const authController = {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = loginSchema.parse(req.body);
      const result = await authService.login(payload, {
        correlationId: req.correlationId,
        ipAddress: req.ip,
        userAgent: req.header('user-agent'),
      });
      setAuthCookies(res, result);
      sendSuccess(req, res, {
        user: result.user,
        accessToken: result.accessToken,
        csrfToken: result.csrfToken,
      });
    } catch (err) {
      next(err);
    }
  },

  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = registerSchema.parse(req.body);
      const result = await authService.register(payload, {
        correlationId: req.correlationId,
        ipAddress: req.ip,
      });
      setAuthCookies(res, result);
      sendSuccess(req, res, {
        user: result.user,
        accessToken: result.accessToken,
        csrfToken: result.csrfToken,
      }, 201);
    } catch (err) {
      next(err);
    }
  },

  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const refreshToken = req.cookies?.resqnet_refresh as string | undefined;
      if (!refreshToken) {
        throw new UnauthorizedError('Missing refresh token');
      }
      const result = await authService.refresh(refreshToken);
      setAuthCookies(res, result);
      sendSuccess(req, res, {
        user: result.user,
        accessToken: result.accessToken,
        csrfToken: result.csrfToken,
      });
    } catch (err) {
      next(err);
    }
  },

  async logout(req: Request, res: Response) {
    res.clearCookie('resqnet_access', { path: '/' });
    res.clearCookie('resqnet_refresh', { path: '/api/v1/auth' });
    res.clearCookie('resqnet_csrf', { path: '/' });
    sendSuccess(req, res, { loggedOut: true });
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw new UnauthorizedError();
      const user = await authService.getCurrentUser(req.user.userId);
      sendSuccess(req, res, user);
    } catch (err) {
      next(err);
    }
  },
};
