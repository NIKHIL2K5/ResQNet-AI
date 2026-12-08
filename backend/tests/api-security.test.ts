import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { RoleName } from '@resqnet/shared-contracts';
import { createApp } from '../src/app';
import { env } from '../src/config/env';

const app = createApp();

function makeToken(role: RoleName) {
  return jwt.sign(
    {
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'test@resqnet.demo',
      role,
      fullName: 'Test Operator',
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '10m' }
  );
}

describe('Backend API Security, Validation & RBAC', () => {
  it('exposes sanitized /health without leaking secrets', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('JWT_ACCESS_SECRET');
    expect(serialized).not.toContain('GEMINI_API_KEY');
  });

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const res = await request(app).get('/api/v1/incidents');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('enforces RBAC: VIEWER cannot create incidents or approve relief plans', async () => {
    const viewerToken = makeToken(RoleName.VIEWER);

    const incRes = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        title: 'Unauthorized Incident',
        description: 'Viewer attempting write',
        disasterType: 'FLOOD',
        severity: 'HIGH',
        latitude: 17.38,
        longitude: 78.48,
        totalAffectedPopulation: 100,
      });
    expect(incRes.status).toBe(403);

    const aprRes = await request(app)
      .post('/api/v1/approvals/00000000-0000-0000-0000-000000000010/decide')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ decision: 'APPROVE', confirmedExecution: true });
    expect(aprRes.status).toBe(403);
  });

  it('rejects invalid coordinates and negative population via Zod validation', async () => {
    const coordToken = makeToken(RoleName.EMERGENCY_COORDINATOR);

    const badLat = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({
        title: 'Invalid Coordinates Test',
        description: 'Testing coordinate validation boundaries',
        disasterType: 'FLOOD',
        severity: 'HIGH',
        latitude: 120.5,
        longitude: 78.5,
        totalAffectedPopulation: 100,
      });
    expect(badLat.status).toBe(400);
    expect(badLat.body.error.code).toBe('VALIDATION_ERROR');

    const negPop = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({
        title: 'Negative Population Test',
        description: 'Testing negative population rejection',
        disasterType: 'FLOOD',
        severity: 'HIGH',
        latitude: 17.4,
        longitude: 78.5,
        totalAffectedPopulation: -10,
      });
    expect(negPop.status).toBe(400);
  });

  it('rejects negative inventory quantities and non-UUID IDs (SQLi/IDOR protection)', async () => {
    const whToken = makeToken(RoleName.WAREHOUSE_MANAGER);

    const negStock = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${whToken}`)
      .send({
        warehouseId: 'not-a-uuid; DROP TABLE users;--',
        sku: 'WTR-1',
        name: 'Water',
        category: 'DRINKING_WATER',
        unit: 'liters',
        unitWeightKg: 1,
        quantityOnHand: -5,
      });
    expect(negStock.status).toBe(400);
  });

  it('enforces internal service authentication on internal AI callback', async () => {
    const noSecret = await request(app)
      .post('/api/v1/agents/internal/execution-callback')
      .send({ workflowId: 'x', currentState: 'FAILED' });
    expect(noSecret.status).toBe(401);
  });

  it('enforces human confirmation flag on approval decision', async () => {
    const coordToken = makeToken(RoleName.EMERGENCY_COORDINATOR);
    const res = await request(app)
      .post('/api/v1/approvals/00000000-0000-0000-0000-000000000010/decide')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ decision: 'APPROVE', confirmedExecution: false });
    expect(res.status).toBe(400);
  });
});
