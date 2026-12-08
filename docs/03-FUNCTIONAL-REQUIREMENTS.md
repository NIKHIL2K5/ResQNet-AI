# 03 — Functional Requirements

| Domain | Requirement | Enforcement Layer |
|---|---|---|
| Incident Intake | Duplicate detection, valid coordinates, non-negative population, Cloudinary evidence | Backend Zod + Service + Prisma |
| Assessment | Open-Meteo live weather integration, stale/conflicting signal detection | Backend + Assessment Agent |
| Inventory | Non-negative stock, expired batch exclusion, transactional reservations | PostgreSQL + Optimistic Locking |
| Fleet & Routing | Capacity checks, no double booking, OSRM + road hazard exclusion | Deterministic Optimizer + Route Agent |
| AI Swarm | 8 specialized agents, bounded steps, concurrent Resource+Fleet discovery | Python FastAPI Orchestrator |
| Human Safety | Explicit human confirmation required prior to reservation/dispatch | Approvals Service + UI Dialog |
| Real-Time | Persisted-first Socket.IO broadcast with room authorization & resync | Express + Socket.IO |
| Observability | Correlation IDs, sanitized provider health, immutable audit logs | Pino + AuditLog Table |
