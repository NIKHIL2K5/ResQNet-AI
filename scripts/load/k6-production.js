import http from 'k6/http';
import { check, group, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '15s', target: 10 },
    { duration: '30s', target: 25 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800', 'p(99)<1500'],
  },
};

const API_URL = __ENV.API_URL || 'http://localhost:4000';
const DEMO_EMAIL = __ENV.DEMO_EMAIL || 'coordinator@resqnet.demo';
const DEMO_PASSWORD = __ENV.DEMO_PASSWORD || 'ResQNet@Demo2026!';

export default function () {
  group('Health & Readiness', () => {
    const health = http.get(`${API_URL}/health`);
    check(health, { 'health 200': (r) => r.status === 200 });
  });

  group('Authenticated Operational Reads', () => {
    const loginRes = http.post(
      `${API_URL}/api/v1/auth/login`,
      JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
      { headers: { 'Content-Type': 'application/json' } }
    );
    const ok = check(loginRes, { 'login 200': (r) => r.status === 200 });
    if (!ok) return;

    const token = loginRes.json('data.accessToken');
    const authHeaders = { headers: { Authorization: `Bearer ${token}` } };

    const dash = http.get(`${API_URL}/api/v1/dashboard`, authHeaders);
    check(dash, { 'dashboard 200': (r) => r.status === 200 });

    const inc = http.get(`${API_URL}/api/v1/incidents`, authHeaders);
    check(inc, { 'incidents 200': (r) => r.status === 200 });

    const inv = http.get(`${API_URL}/api/v1/resources`, authHeaders);
    check(inv, { 'resources 200': (r) => r.status === 200 });
  });

  sleep(1);
}
