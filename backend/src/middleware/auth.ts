import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { RoleName } from '@resqnet/shared-contracts';
import { env, allowedOrigins } from '../config/env';
import { ForbiddenError, UnauthorizedError } from '../common/errors';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: RoleName;
  fullName: string;
  type: 'access';
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const bearer = req.header('authorization');
  const cookieToken = req.cookies?.resqnet_access as string | undefined;
  const token = bearer?.startsWith('Bearer ') ? bearer.slice(7).trim() : cookieToken;

  if (!token) {
    return next(new UnauthorizedError('Missing authentication token'));
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.type !== 'access') {
      return next(new UnauthorizedError('Invalid token type'));
    }
    req.user = {
      userId: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      fullName: decoded.fullName,
    };
    return next();
  } catch {
    return next(new UnauthorizedError('Invalid or expired authentication token'));
  }
}

/**
 * CSRF protection for cookie-authenticated mutating requests:
 * When auth comes from cookie (not Authorization header), verify Origin/Referer against allowlist
 * or require matching X-CSRF-Token double-submit cookie.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(req.method)) return next();

  const usesBearer = req.header('authorization')?.startsWith('Bearer ');
  if (usesBearer) return next();

  const origin = req.header('origin');
  if (origin && !allowedOrigins.includes(origin)) {
    return next(new ForbiddenError('CSRF origin check failed'));
  }

  const csrfExemptAuthPaths = new Set([
    '/api/v1/auth/login',
    '/api/v1/auth/register',
    '/api/v1/auth/refresh',
    '/api/v1/auth/logout',
  ]);
  if (csrfExemptAuthPaths.has(req.path)) return next();

  const csrfCookie = req.cookies?.resqnet_csrf as string | undefined;
  const csrfHeader = req.header('x-csrf-token');
  if (req.cookies?.resqnet_access && (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader)) {
    return next(new ForbiddenError('Missing or invalid CSRF token'));
  }

  return next();
}

export function requireRole(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError());
    }
    if (req.user.role === RoleName.SUPER_ADMIN || allowedRoles.includes(req.user.role as RoleName)) {
      return next();
    }
    return next(new ForbiddenError(`Role ${req.user.role} is not authorized for this operation`));
  };
}

export function authenticateInternalService(req: Request, _res: Response, next: NextFunction): void {
  const secret = req.header('x-internal-service-secret');
  if (!secret || secret !== env.INTERNAL_SERVICE_SECRET) {
    return next(new UnauthorizedError('Invalid internal service credentials'));
  }
  return next();
}
