# 06 — API Documentation

Base URL: `/api/v1` (Interactive OpenAPI UI available at `/api/docs`, JSON spec at `/api/openapi.json`).

## Authentication & Security Headers
- Cookies: `resqnet_access` (HttpOnly), `resqnet_refresh` (HttpOnly), `resqnet_csrf` (requires `x-csrf-token` header on cookie-authenticated mutations).
- Bearer token alternative: `Authorization: Bearer <token>`.
- Internal Service-to-Service: `x-internal-service-secret` required on `/api/v1/agents/internal/*` and Python AI `/internal/v1/*`.

## Core Versioned Endpoints
- `POST /api/v1/auth/login`, `POST /api/v1/auth/register`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- `GET /api/v1/dashboard`
- `GET /api/v1/incidents`, `GET /api/v1/incidents/:id`, `GET /api/v1/incidents/:id/rag-guidance`, `POST /api/v1/incidents/:id/confirm`, `PATCH /api/v1/incidents/:id/status`
- `GET / POST /api/v1/affected-zones`
- `GET /api/v1/assessments`, `POST /api/v1/assessments/run`
- `GET / POST /api/v1/warehouses`, `PATCH /api/v1/warehouses/:id/availability`
- `GET / POST /api/v1/resources`, `PATCH /api/v1/resources/:id/adjust`, `POST /api/v1/resources/release-expired`
- `GET / POST /api/v1/suppliers`
- `GET / POST /api/v1/fleet`, `PATCH /api/v1/fleet/:id/telemetry`, `PATCH /api/v1/fleet/:id/status`
- `GET / POST /api/v1/drivers`
- `GET / POST /api/v1/road-hazards`, `PATCH /api/v1/road-hazards/:id/status`
- `GET /api/v1/routes`, `GET /api/v1/routes/geocode`, `POST /api/v1/routes/plan`
- `GET /api/v1/relief-plans`, `POST /api/v1/relief-plans/generate`
- `GET /api/v1/approvals`, `POST /api/v1/approvals/:id/decide`
- `GET /api/v1/relief-orders`, `POST /api/v1/relief-orders/:id/cancel`
- `GET /api/v1/deliveries`, `PATCH /api/v1/deliveries/:id/status`
- `GET /api/v1/agents/health`, `GET /api/v1/agents/workflows`, `GET /api/v1/agents/executions/:id`
- `GET /api/v1/knowledge/ingestion-status`, `GET / POST /api/v1/knowledge/documents`, `GET / DELETE /api/v1/knowledge/documents/:id`, `POST /api/v1/knowledge/documents/:id/reindex`
- `GET /api/v1/rag/health`, `POST /api/v1/rag/query`, `POST /api/v1/rag/retrieve`, `GET /api/v1/rag/logs`
- `GET / POST /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`
- `GET /api/v1/analytics`, `GET /api/v1/audit-logs`
- `GET /api/v1/media/cloudinary-signature`, `POST /api/v1/media/upload`
- `POST /api/v1/demo/reset`
