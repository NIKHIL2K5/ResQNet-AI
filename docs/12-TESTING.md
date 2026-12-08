# 12 — Testing Strategy & Execution

## Automated Suites Implemented
1. **Backend Unit & Optimization (`backend/tests/deterministic-optimizer.test.ts`)**: Vitest tests for zero/negative population, expired stock exclusion, unavailable warehouse exclusion, vehicle capacity & single-booking enforcement, zero vehicles, blocked road exclusion, priority sorting.
2. **Backend Security & Validation (`backend/tests/api-security.test.ts`)**: Supertest integration checks for 401 auth, RBAC 403, invalid coordinates, negative quantities, SQLi UUID validation, internal service secret enforcement, human confirmation requirement, secret redaction.
3. **Approval Concurrency & Stale Guards (`backend/tests/approvals-and-transactions.test.ts`)**: Stale/expired plan rejection, duplicate approval prevention, incident-plan mismatch rejection.
4. **Python AI Gateway & Agents (`ai-service/tests/test_ai_gateway.py`, `test_workflow_and_agents.py`)**: Pytest suite covering HTTP 401 circuit disable, HTTP 429 & 500 failover, malformed JSON retry, all-provider `AI_UNAVAILABLE` deterministic fallback, prompt injection sanitization, safety policy bypass rejection, hallucinated ID rejection, and 8-agent orchestration.
5. **Frontend Smoke (`frontend/tests/smoke.test.ts`)**, **Playwright E2E (`scripts/e2e/resqnet.spec.ts`)**, **k6 Load (`scripts/load/k6-smoke.js`)**, and **OWASP ZAP (`scripts/security/zap-baseline.sh`)**.
