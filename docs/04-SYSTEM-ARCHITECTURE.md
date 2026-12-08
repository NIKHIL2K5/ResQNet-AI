# 04 — System Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend (Vercel - React + Vite + Leaflet)"]
    UI["20 Command Center Screens"]
    RQ["TanStack Query + Zustand"]
    SIO_C["Socket.IO Client"]
  end

  subgraph Backend["Backend Modular Monolith (Render - Express + TS)"]
    API["REST API /api/v1/* + OpenAPI"]
    AUTH["Argon2id + JWT Cookies + RBAC + CSRF"]
    OPT["Deterministic Optimizer & Policy Gate"]
    SIO_S["Authenticated Socket.IO Server"]
    EXT["Open-Meteo / OSRM / Nominatim Clients"]
  end

  subgraph CloudData["Cloud Data & Media"]
    NEON[("Neon Cloud PostgreSQL (Pooled + Direct)")]
    CLD[("Cloudinary Cloud Media Storage")]
  end

  subgraph AISvc["Python AI Service (Render - FastAPI)"]
    ORCH["Explicit Finite-State Orchestrator (8 Agents)"]
    GW["Multi-Provider AI Gateway + Circuit Breaker"]
    ORTOOLS["Google OR-Tools (Optional Solver)"]
  end

  UI --> API
  SIO_C <--> SIO_S
  API --> AUTH
  API --> OPT
  API --> NEON
  API --> CLD
  API --> EXT
  API -->|x-internal-service-secret| ORCH
  ORCH --> GW
  ORCH --> ORTOOLS
```
