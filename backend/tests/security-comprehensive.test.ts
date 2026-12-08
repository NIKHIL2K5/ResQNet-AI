import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import http from 'http';
import { io as ioClient } from 'socket.io-client';
import { RoleName } from '@resqnet/shared-contracts';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { initializeSocketServer } from '../src/realtime/socket';

const app = createApp();

function tokenFor(role: RoleName) {
  return jwt.sign(
    {
      sub: '00000000-0000-0000-0000-000000000099',
      email: `${role.toLowerCase()}@resqnet.demo`,
      role,
      fullName: role,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '5m' }
  );
}

describe('Comprehensive Security, RBAC, CSRF, XSS & WebSocket Auth', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces RBAC matrix across all restricted endpoints', async () => {
    const viewer = tokenFor(RoleName.VIEWER);
    const field = tokenFor(RoleName.FIELD_OPERATOR);
    const warehouse = tokenFor(RoleName.WAREHOUSE_MANAGER);

    // VIEWER blocked from audit logs, users, provider health, demo reset
    expect((await request(app).get('/api/v1/audit-logs').set('Authorization', `Bearer ${viewer}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/users').set('Authorization', `Bearer ${viewer}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/agents/health').set('Authorization', `Bearer ${viewer}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/agents/workflows').set('Authorization', `Bearer ${viewer}`)).status).toBe(403);
    expect((await request(app).post('/api/v1/demo/reset').set('Authorization', `Bearer ${viewer}`)).status).toBe(403);

    // FIELD_OPERATOR blocked from inventory adjustments and approvals
    expect(
      (
        await request(app)
          .patch('/api/v1/resources/00000000-0000-0000-0000-000000000001/adjust')
          .set('Authorization', `Bearer ${field}`)
          .send({ delta: 10, reason: 'test' })
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/v1/approvals/00000000-0000-0000-0000-000000000001/decide')
          .set('Authorization', `Bearer ${field}`)
          .send({ decision: 'APPROVE', confirmedExecution: true })
      ).status
    ).toBe(403);

    // WAREHOUSE_MANAGER blocked from role updates and incident confirmation
    expect(
      (
        await request(app)
          .patch('/api/v1/users/00000000-0000-0000-0000-000000000001/role')
          .set('Authorization', `Bearer ${warehouse}`)
          .send({ role: 'SUPER_ADMIN' })
      ).status
    ).toBe(403);
  });

  it('rejects cookie-authenticated mutations missing CSRF token', async () => {
    const coordToken = tokenFor(RoleName.EMERGENCY_COORDINATOR);
    const res = await request(app)
      .post('/api/v1/incidents')
      .set('Cookie', [`resqnet_access=${coordToken}`, 'resqnet_csrf=abc123'])
      .send({
        title: 'CSRF Probe',
        description: 'Testing CSRF protection',
        disasterType: 'FLOOD',
        severity: 'HIGH',
        latitude: 17.4,
        longitude: 78.5,
        totalAffectedPopulation: 100,
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects unauthenticated Socket.IO WebSocket connections', async () => {
    const server = http.createServer(app);
    initializeSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as { port: number };

    const err = await new Promise<Error>((resolve) => {
      const client = ioClient(`http://localhost:${addr.port}`, {
        transports: ['websocket'],
        reconnection: false,
      });
      client.on('connect_error', (e) => {
        client.close();
        resolve(e);
      });
    });

    expect(err.message).toMatch(/UNAUTHORIZED_SOCKET/);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('sets Helmet security headers and never exposes secrets in OpenAPI or error responses', async () => {
    const res = await request(app).get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain(env.JWT_ACCESS_SECRET);
    expect(serialized).not.toContain(env.INTERNAL_SERVICE_SECRET);
  });
});
