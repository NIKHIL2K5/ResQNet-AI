# 10 — Deterministic Optimization Algorithms

LLMs are **never** used as numerical optimization solvers. All resource and fleet math executes deterministically in `backend/src/modules/optimization/deterministic-optimizer.ts` and `ai-service/app/optimization/deterministic_engine.py`:

1. **Demand Formula**:
   $$\text{Demand}_{c,z} = \lceil \text{Population}_z \times \text{Rate}_c \times \text{PlanningPeriodDays} \rceil$$
2. **Zone Priority Scoring** (configurable demonstrator weights — not official humanitarian standards):
   $$\text{Priority}_z = 0.35\cdot\text{Urgency}_z + 0.30\cdot\frac{\text{Pop}_z}{\max(\text{Pop})} + 0.20\cdot\text{Severity}_z + 0.15\cdot\text{Vulnerability}_z$$
3. **Hard Constraints**:
   - Expired inventory batches (`isExpired` or `expiresAt <= now`) excluded.
   - Unavailable warehouses (`isAvailable = false`) excluded.
   - Reserved + newly allocated quantity never exceeds `quantityOnHand`.
   - Vehicle `maxWeightKg` never exceeded; each vehicle assigned at most once per plan.
   - `BLOCKED` and `FLOODED` roads excluded; `RESTRICTED`, `UNKNOWN`, and expired hazard segments generate explicit warnings.
   - Partial allocation supported; unmet demand reported explicitly per zone & category.
4. **Optional Google OR-Tools Solver**: `solve_ortools_allocation_demo()` provides GLOP linear-programming minimum-distance assignment when `ortools` is installed.
