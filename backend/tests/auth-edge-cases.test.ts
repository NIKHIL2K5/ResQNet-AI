import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import * as argon2 from 'argon2';
import { RoleName } from '@prisma/client';
import { createApp } from '../src/app';
import { authRepository } from '../src/modules/auth/auth.repository';
import { auditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import { buildNeonDatasourceUrl } from '../src/config/prisma';

const app = createApp();

describe('Auth Edge Cases & Neon Pool Configuration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditLogsService, 'record').mockResolvedValue({} as any);
  });

  it('automatically configures pgbouncer=true, connect_timeout, and pool_timeout on Neon pooler URLs', () => {
    const normalized = buildNeonDatasourceUrl(
      'postgresql://user:pass@ep-demo-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'
    );
    expect(normalized).toContain('pgbouncer=true');
    expect(normalized).toContain('connect_timeout=30');
    expect(normalized).toContain('pool_timeout=30');
    expect(normalized).toContain('connection_limit=1');
  });

  it('normalizes mixed-case & padded emails and succeeds with valid Argon2id credentials', async () => {
    const hash = await argon2.hash('ResQNet@Demo2026!', { type: argon2.argon2id });
    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValue({
      id: 'u-1',
      email: 'coordinator@resqnet.demo',
      passwordHash: hash,
      fullName: 'Meera Reddy',
      isActive: true,
      deletedAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
      avatarCloudinaryUrl: null,
      role: { id: 'r-1', name: RoleName.EMERGENCY_COORDINATOR },
    } as any);
    vi.spyOn(authRepository, 'recordSuccessfulLogin').mockResolvedValue({} as any);

    const res = await request(app).post('/api/v1/auth/login').send({
      email: '  COORDINATOR@ResQNet.Demo  ',
      password: 'ResQNet@Demo2026!',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe('EMERGENCY_COORDINATOR');
    expect(res.body.data.accessToken).toBeUndefined();
    expect(res.headers['set-cookie'].some((cookie: string) => cookie.startsWith('resqnet_access=') && cookie.includes('HttpOnly'))).toBe(true);
  });

  it('rejects empty password and invalid email format with 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'not-an-email',
      password: '',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects deactivated accounts with 403 FORBIDDEN', async () => {
    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValue({
      id: 'u-2',
      email: 'disabled@resqnet.demo',
      passwordHash: 'unused',
      fullName: 'Disabled User',
      isActive: false,
      deletedAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
      role: { id: 'r-1', name: RoleName.VIEWER },
    } as any);

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'disabled@resqnet.demo',
      password: 'SomePassword123',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/deactivated/i);
  });

  it('rejects locked accounts with remaining lockout time', async () => {
    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValue({
      id: 'u-3',
      email: 'locked@resqnet.demo',
      passwordHash: 'unused',
      fullName: 'Locked User',
      isActive: true,
      deletedAt: null,
      failedLoginAttempts: 5,
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
      role: { id: 'r-1', name: RoleName.VIEWER },
    } as any);

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'locked@resqnet.demo',
      password: 'SomePassword123',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/locked/i);
  });

  it('handles corrupted passwordHash safely without throwing 500', async () => {
    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValue({
      id: 'u-4',
      email: 'corrupt@resqnet.demo',
      passwordHash: 'not-a-valid-argon2-hash',
      fullName: 'Corrupt Hash User',
      isActive: true,
      deletedAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
      role: { id: 'r-1', name: RoleName.VIEWER },
    } as any);
    vi.spyOn(authRepository, 'recordFailedAttempt').mockResolvedValue({} as any);

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'corrupt@resqnet.demo',
      password: 'SomePassword123',
    });
    expect(res.status).toBe(401);
  });

  it('allows re-login when stale resqnet_access cookie exists without x-csrf-token header', async () => {
    const hash = await argon2.hash('ResQNet@Demo2026!', { type: argon2.argon2id });
    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValue({
      id: 'u-5',
      email: 'coordinator@resqnet.demo',
      passwordHash: hash,
      fullName: 'Meera Reddy',
      isActive: true,
      deletedAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
      avatarCloudinaryUrl: null,
      role: { id: 'r-1', name: RoleName.EMERGENCY_COORDINATOR },
    } as any);
    vi.spyOn(authRepository, 'recordSuccessfulLogin').mockResolvedValue({} as any);

    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', ['resqnet_access=stale-cookie-token', 'resqnet_csrf=stale-csrf'])
      .send({
        email: 'coordinator@resqnet.demo',
        password: 'ResQNet@Demo2026!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
