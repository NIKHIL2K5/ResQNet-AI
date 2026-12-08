import * as argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { Prisma, RoleName } from '@prisma/client';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../../common/errors';
import { authRepository } from './auth.repository';
import { AuthTokensResult, LoginInput, RegisterUserInput } from './auth.types';
import { auditLogsService } from '../audit-logs/audit-logs.service';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
// Pre-computed Argon2id dummy hash for constant-time rejection when email does not exist
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

async function withTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      (err.code === 'P2024' || err.code === 'P1001' || err.code === 'P1002')
    ) {
      await new Promise((r) => setTimeout(r, 600));
      return fn();
    }
    throw err;
  }
}

async function safeAuditRecord(input: Parameters<typeof auditLogsService.record>[0]) {
  try {
    await auditLogsService.record(input);
  } catch (err) {
    logger.warn({ err, action: input.action }, 'Non-fatal audit log write failed during auth');
  }
}

function signTokens(user: {
  id: string;
  email: string;
  fullName: string;
  role: { name: RoleName };
}) {
  const accessToken = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role.name,
      fullName: user.fullName,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'] }
  );

  const refreshToken = jwt.sign(
    {
      sub: user.id,
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_TTL as jwt.SignOptions['expiresIn'] }
  );

  const csrfToken = crypto.randomBytes(24).toString('hex');
  return { accessToken, refreshToken, csrfToken };
}

export const authService = {
  async login(
    input: LoginInput,
    context: { correlationId?: string; ipAddress?: string; userAgent?: string }
  ): Promise<AuthTokensResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await withTransientRetry(() => authRepository.findUserByEmail(normalizedEmail));

    if (!user || user.deletedAt || (env.NODE_ENV === 'production' && normalizedEmail.endsWith('@resqnet.demo'))) {
      // Constant-time verification against dummy hash prevents user-email timing enumeration
      await argon2.verify(DUMMY_ARGON2_HASH, input.password).catch(() => false);
      await safeAuditRecord({
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        correlationId: context.correlationId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        metadata: { reason: 'unknown_or_deleted_user', email: normalizedEmail },
      });
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isActive) {
      await safeAuditRecord({
        actorId: user.id,
        actorRole: user.role.name,
        action: 'AUTH_LOGIN_BLOCKED_INACTIVE',
        resourceType: 'User',
        resourceId: user.id,
        correlationId: context.correlationId,
        ipAddress: context.ipAddress,
      });
      throw new ForbiddenError('Account is deactivated. Contact an administrator.');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const remainingMins = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
      throw new ForbiddenError(
        `Account temporarily locked due to repeated failed logins. Try again in ${remainingMins} minute(s).`
      );
    }

    let valid = false;
    try {
      valid = await argon2.verify(user.passwordHash, input.password);
    } catch {
      valid = false;
    }

    if (!valid) {
      // If previous lock expired, start fresh from 1
      const baseAttempts =
        user.lockedUntil && user.lockedUntil <= new Date() ? 0 : user.failedLoginAttempts;
      const nextAttempts = baseAttempts + 1;
      const lockedUntil =
        nextAttempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCK_DURATION_MS) : null;

      await withTransientRetry(() =>
        authRepository.recordFailedAttempt(user.id, nextAttempts, lockedUntil)
      );
      await safeAuditRecord({
        actorId: user.id,
        actorRole: user.role.name,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        resourceId: user.id,
        correlationId: context.correlationId,
        ipAddress: context.ipAddress,
        metadata: { attempts: nextAttempts, locked: Boolean(lockedUntil) },
      });
      throw new UnauthorizedError('Invalid email or password');
    }

    await withTransientRetry(() => authRepository.recordSuccessfulLogin(user.id));
    const tokens = signTokens(user);

    await safeAuditRecord({
      actorId: user.id,
      actorRole: user.role.name,
      action: 'AUTH_LOGIN_SUCCESS',
      resourceType: 'User',
      resourceId: user.id,
      correlationId: context.correlationId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role.name,
        avatarUrl: user.avatarCloudinaryUrl,
        isActive: user.isActive,
      },
    };
  },

  async register(
    input: RegisterUserInput,
    context: { correlationId?: string; ipAddress?: string }
  ): Promise<AuthTokensResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await withTransientRetry(() => authRepository.findUserByEmail(normalizedEmail));
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const viewerRole = await withTransientRetry(() => authRepository.findRoleByName(RoleName.VIEWER));
    if (!viewerRole) {
      throw new Error('Default VIEWER role not seeded');
    }

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    const user = await withTransientRetry(() =>
      authRepository.createUser({
        email: normalizedEmail,
        passwordHash,
        fullName: input.fullName.trim(),
        phone: input.phone?.trim(),
        roleId: viewerRole.id,
      })
    );

    await safeAuditRecord({
      actorId: user.id,
      actorRole: user.role.name,
      action: 'AUTH_USER_REGISTERED',
      resourceType: 'User',
      resourceId: user.id,
      correlationId: context.correlationId,
      ipAddress: context.ipAddress,
    });

    const tokens = signTokens(user);
    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role.name,
        avatarUrl: user.avatarCloudinaryUrl,
        isActive: user.isActive,
      },
    };
  },

  async refresh(refreshToken: string): Promise<AuthTokensResult> {
    try {
      const payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { sub: string; type: string };
      if (payload.type !== 'refresh') {
        throw new UnauthorizedError('Invalid refresh token');
      }
      const user = await withTransientRetry(() => authRepository.findUserById(payload.sub));
      if (!user || !user.isActive || user.deletedAt) {
        throw new UnauthorizedError('User no longer active');
      }
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        throw new ForbiddenError('Account is locked');
      }
      const tokens = signTokens(user);
      return {
        ...tokens,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role.name,
          avatarUrl: user.avatarCloudinaryUrl,
          isActive: user.isActive,
        },
      };
    } catch (err) {
      if (err instanceof ForbiddenError) throw err;
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
  },

  async getCurrentUser(userId: string) {
    const user = await withTransientRetry(() => authRepository.findUserById(userId));
    if (!user || user.deletedAt || !user.isActive) {
      throw new UnauthorizedError('Account not found or inactive');
    }
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role.name,
      avatarUrl: user.avatarCloudinaryUrl,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
    };
  },
};
