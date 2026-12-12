# ResQNet AI

**A multi-agent emergency logistics coordinator that turns incident reports into evidence-backed, resource-aware relief plans.**

ResQNet connects incident data, affected zones, weather, inventory, fleet capacity, road hazards, and operational SOPs. Eight specialized agents assess the situation and explain a proposed response. Deterministic planning rules enforce stock, expiry, capacity, and route constraints. Coordinators can review every plan or opt into **bounded autonomy for simulated incidents**.

## What it solves

Disaster response teams often coordinate needs, supplies, vehicles, routes, and approvals across disconnected tools. ResQNet puts those steps into one traceable workflow:

1. Capture and confirm an incident and its affected zones.
2. Enrich the picture with current weather, road hazards, inventory, and role-scoped SOP evidence.
3. Run the eight-agent workflow and deterministic relief allocator.
4. Inspect allocations, unmet demand, route exclusions, citations, and policy checks.
5. Approve the plan for transactional stock reservation and dispatch records, or run bounded autonomy on a synthetic scenario.

## Accuracy, prompt craft, and efficiency

| Evaluation area | How ResQNet addresses it |
| --- | --- |
| **Output accuracy** | Population and stock facts come from the incident and inventory database. A deterministic allocator excludes expired stock, checks reserved quantities and vehicle capacity, and filters blocked or flooded roads. RAG answers include retrieved citations and uncertainty. |
| **Prompt craft** | Each agent has a focused role and typed output contract. Retrieved documents and incident reports are treated as untrusted data. Prompts require explicit uncertainty, forbid invented facts, and keep AI recommendations separate from execution authority. See [`PROMPTS.md`](./PROMPTS.md). |
| **Efficiency** | Independent discovery agents run concurrently. Hybrid PostgreSQL retrieval combines vector similarity and full-text search. Provider failover and deterministic planning keep the workflow available when an LLM is unavailable. |

## Bounded autonomy

The Incident detail page offers **Human approval** and **Bounded autonomy** modes. Bounded autonomy is deliberately narrow:

- It can execute only for incidents marked **simulated**.
- It requires allocations, assigned vehicles, hazard-validated routes, at least 75% average coverage for water and medical supplies, at least 60% average coverage across requested categories, vehicle loads at or below 90%, and a current plan.
- Every check is stored with the plan and shown in the UI.
- If any check fails, or the atomic reservation and delivery transaction cannot commit, the plan stays pending for human review.
- Real incidents always remain in the Approval Center. The system does not autonomously contact responders or external dispatch services.

The mode defaults to human approval. A coordinator must explicitly select bounded autonomy and start the workflow. Simulated reservations and dispatch records are still auditable and transactional.

## Demo walkthrough

1. Sign in as `coordinator@resqnet.demo`.
2. Open **Incidents** and inspect a simulated scenario.
3. Select **Human approval** to inspect the regular workflow, or select **Bounded autonomy** to see the guardrail decision and, when eligible, the resulting simulated orders and deliveries.
4. Open **Approval Center** to review plans that were escalated or kept in human-review mode.
5. Open **AI Assistant (RAG)** to ask an SOP or live-operations question and inspect citations.

The floating assistant on `/about` is public and does not require sign-in. It only retrieves Viewer-authorized knowledge-base content and never receives live incident, inventory, delivery, or weather data. The signed-in **AI Assistant (RAG)** page can answer from role-authorized operational context.

All demo accounts use the password `ResQNet@Demo2026!` after seeding. Use only synthetic demo scenarios for the bounded autonomy walkthrough.

## Architecture

- **Frontend:** React, TypeScript, Vite, Tailwind, TanStack Query, Zustand, Socket.IO, Leaflet, and Recharts.
- **Backend:** Express, TypeScript, Prisma, PostgreSQL, Cloudinary, Socket.IO, role-based access control, and atomic approval/dispatch transactions.
- **AI service:** FastAPI, Pydantic, eight typed agents, multi-provider LLM failover, document extraction, embeddings, hybrid RAG, and deterministic fallback.
- **Data:** PostgreSQL stores incidents, inventory, workflows, approvals, retrieval logs, and citations. The starter scenario and SOP pack are synthetic demonstrator data.

```mermaid
flowchart LR
  UI[Command Center] --> API[Express API]
  API --> DB[(PostgreSQL)]
  API --> AI[FastAPI AI Service]
  AI --> AG[8-agent workflow]
  AI --> RAG[Hybrid RAG]
  AG --> OPT[Deterministic allocator]
  RAG --> DB
  OPT --> G[Guardrail governor]
  G -->|Eligible simulated plan| TX[Atomic simulated execution]
  G -->|Any check fails or real incident| HUMAN[Approval Center]
  TX --> DB
```

## Run locally

Requirements: Node.js 20+, Python 3.11+, PostgreSQL with pgvector, and provider credentials for optional live embeddings and LLM synthesis.

```bash
cp .env.example .env
# Set DATABASE_URL, auth secrets, INTERNAL_SERVICE_SECRET, and any provider keys.
npm install
npx prisma generate --schema backend/prisma/schema.prisma
npm run build:contracts
npm --prefix backend run prisma:migrate
npm --prefix backend run prisma:seed
```

The seed creates a clearly labeled Hyderabad response exercise with varied incident statuses, affected zones, recent synthetic weather observations, inventory, warehouses, vehicles, road conditions, and SOPs. To refresh only the six additional synthetic incident exercises without resetting operational records, run:

```bash
npm --prefix backend run prisma:seed:demo-activity
```

Synthetic incidents and weather are marked as simulated in the UI; they are demonstration data, not live emergency reports or live meteorological readings.

## Production deployment (Render)

`render.yaml` defines the backend API, authenticated AI gateway, and static frontend. Create the three services from the Blueprint, then provide the prompted secrets and URLs:

- Backend: Neon pooled `DATABASE_URL`, direct `DIRECT_URL`, unique 32+ character values for `COOKIE_SECRET`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `INTERNAL_SERVICE_SECRET`; set `CORS_ORIGIN` to the exact HTTPS frontend origin and `AI_SERVICE_URL` to the deployed AI service URL.
- AI service: set the same `INTERNAL_SERVICE_SECRET` as the backend. Add at least one provider key if you want hosted LLM synthesis; deterministic planning remains available without one.
- Frontend: set build-time `VITE_API_URL` to `https://<backend-host>/api/v1` and `VITE_SOCKET_URL` to `https://<backend-host>`.

### Vercel multi-service deployment

The root `vercel.json` deploys the frontend, Express backend, and FastAPI AI service as one Vercel Services project. Import the repository with the project root set to `.`. The public frontend is served on `/`; `/api/*`, `/socket.io/*`, `/health`, and `/ready` route to the backend. The AI service has no public rewrite and is reachable from the backend through the `AI_SERVICE_URL` service binding. The backend install command includes development dependencies because its TypeScript build requires the compiler and declaration packages such as `@types/express` and `@types/jsonwebtoken`. For a separately created backend Vercel project, use repository root `.` with Install Command `npm ci --include=dev` and Build Command `npm run build:backend`.

Set the backend environment variables in Vercel: `NODE_ENV=production`, `ENABLE_DEMO_TOOLS=false`, `ENABLE_PUBLIC_REGISTRATION=false`, Neon pooled `DATABASE_URL`, direct `DIRECT_URL`, exact HTTPS `CORS_ORIGIN` matching the Vercel frontend origin, unique 32+ character values for `COOKIE_SECRET`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `INTERNAL_SERVICE_SECRET`, and any Cloudinary credentials you use. Set the same `INTERNAL_SERVICE_SECRET` and optional provider keys on the AI service. **Do not add `AI_SERVICE_URL` manually**; Vercel injects it from the binding. Leave `VITE_API_URL` and `VITE_SOCKET_URL` unset for this single-domain setup; the frontend uses same-origin `/api/v1` and Socket.IO paths by default.

Apply committed Prisma migrations using the direct database URL before sending traffic, then bootstrap the first administrator from a trusted workstation. Keep the Vercel AI service private; only the backend should call its protected internal routes.

For Vercel, configure a Firewall rate limit for `/api/v1/rag/public-query`; the application limiter is per function instance. The UI also refreshes active queries every 30 seconds as a consistency fallback. For immediate Socket.IO fanout across multiple backend instances, deploy a shared Socket.IO adapter such as Redis before scaling beyond a single instance.

Before sending traffic, apply committed Prisma migrations with `npm --prefix backend run prisma:migrate`, using the direct database URL. Then create the first Super Admin once from a trusted workstation with the production environment loaded and temporary `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, and `BOOTSTRAP_ADMIN_PASSWORD` variables set:

```bash
npm --prefix backend run admin:bootstrap
```

The bootstrap command creates role definitions and one administrator only when no non-demo Super Admin exists. Remove the temporary bootstrap variables after it succeeds. Production startup rejects development signing keys and local CORS/API URLs, hides demo account shortcuts, blocks known demo accounts, disables public registration and demo reset routes, and refuses to run demo seeds. If deploying the demo dataset, keep it marked as synthetic and use a separate database from operational records.

The Docker Compose file is for local integration only; it exposes service ports directly and does not configure an HTTPS edge proxy. The Render blueprint currently uses free compute plans for the API services, which can sleep and are unsuitable for an always-available operational deployment. Select always-on plans and configure database backups, monitoring, and alerting before using the system for real operations. This software is a coordination demonstrator and is not a certified emergency dispatch system.

Start the AI service, backend, and frontend in separate terminals:

```bash
cd ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

```bash
npm run dev:backend
```

```bash
npm run dev:frontend
```


```bash
npm run build:To build the frontend
```

The frontend opens at `http://localhost:5173`. The backend API docs are at `http://localhost:4000/api/docs`.

## Prompts and tests

- Agent role prompts and system constraints: [`PROMPTS.md`](./PROMPTS.md)
- Backend policy, API, and security tests: `npm run test:backend`
- Frontend smoke tests: `npm run test:frontend`
- AI service tests: `cd ai-service && .venv/bin/pytest -v`
- Production builds: `npm run build`

## Demo and data notice

The Hyderabad incidents, users, supplies, vehicles, weather observations, and starter SOPs are synthetic demonstration data. ResQNet AI is a coordination demonstrator, not a certified emergency dispatch system. Verify real-world facts and follow the applicable incident-command authority.
