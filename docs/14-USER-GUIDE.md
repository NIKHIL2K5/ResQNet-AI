# 14 — Operator User Guide (Hyderabad Flood Demo Walkthrough)

1. Sign in at `/login` using the **Emergency Coordinator** quick-select button (`coordinator@resqnet.demo` / `ResQNet@Demo2026!`).
2. Inspect the **Dashboard Overview** (`/`) and **Operations Map** (`/map`) to see the 3 simulated Hyderabad zones (**Uppal**, **LB Nagar**, **Musheerabad** — 2,000 synthetic affected people), 3 regional warehouses, 5 fleet vehicles, and flooded road hazards.
3. Open incident `INC-SIM-HYD-2026-001` from **Incidents** (`/incidents`).
4. Click **Run Assessment + Open-Meteo** to pull live weather data and compute deterministic demand.
5. Click **Run Multi-Agent Relief Plan** to execute all 8 AI agents (or deterministic fallback if no LLM API keys are set).
6. Inspect the execution trace in **AI Command Center** (`/ai-command`) and **Provider Health** (`/provider-health`).
7. Open **Approval Center** (`/approvals`), review allocations, vehicle assignments, unmet demand, and excluded roads, then click **Approve & Reserve Inventory** and confirm in the modal.
8. Track and progress deliveries (`DISPATCHED` -> `IN_TRANSIT` -> `DELIVERED`) in **Delivery Tracking** (`/deliveries`) with optional Cloudinary proof-of-delivery photos.
9. Click **Reset Hyderabad Demo** in the top header anytime to replay the scenario cleanly.
