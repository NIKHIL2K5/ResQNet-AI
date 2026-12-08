# 11 — Security Architecture

- **Password Hashing**: Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
- **Brute-Force Protection**: Per-account lockout after 5 failed attempts + `express-rate-limit` on `/api/v1/auth/*` (15 req / 15m).
- **Session Security**: HttpOnly JWT cookies + CSRF double-submit token + Origin allowlist verification.
- **RBAC**: 6 roles (`SUPER_ADMIN`, `EMERGENCY_COORDINATOR`, `LOGISTICS_MANAGER`, `WAREHOUSE_MANAGER`, `FIELD_OPERATOR`, `VIEWER`) enforced on REST endpoints and WebSocket connections.
- **Input & Injection Hardening**: Zod & Pydantic validation, parameterized Prisma queries, Helmet headers, 10MB JSON body cap, Pino redaction of tokens/passwords/API keys.
- **Service Isolation**: Internal backend <-> AI service requests require `x-internal-service-secret`.
- **Public RAG Boundary**: Guest `/rag/public-query` requests are rate-limited, restricted to Viewer-authorized knowledge chunks, and never receive live operational database context. Administrative retrieval and operational RAG routes remain authenticated.
- **Cloud-Only Storage**: No local disk uploads; Cloudinary handles media via signed/validated uploads.
