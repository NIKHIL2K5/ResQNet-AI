/**
 * Autonomy Governor — decides whether the Coordination Agent may approve and dispatch
 * a relief plan WITHOUT waiting for a human click ("bounded autonomy").
 *
 * The swarm acts autonomously only when every guardrail passes. Any failed guardrail
 * escalates the plan to the human Approval Center with the exact reasons. The function
 * is pure and deterministic so the policy is auditable and unit-testable.
 */

export type AutonomyMode = 'HUMAN_IN_THE_LOOP' | 'BOUNDED_AUTONOMY';

export interface AutonomyPolicy {
  /** Minimum share of requested life-critical supplies (water, medical) the plan must cover. */
  minLifeCriticalCoverage: number;
  /** Minimum share of total requested supplies the plan must cover. */
  minOverallCoverage: number;
  /** Maximum allowed vehicle load as a fraction of rated capacity. */
  maxVehicleUtilization: number;
  /** Simulated scenarios may run autonomously; real incidents require this flag. */
  allowRealIncidents: boolean;
}

export const DEFAULT_AUTONOMY_POLICY: AutonomyPolicy = {
  minLifeCriticalCoverage: 0.75,
  minOverallCoverage: 0.6,
  maxVehicleUtilization: 0.9,
  allowRealIncidents: false,
};

const LIFE_CRITICAL_CATEGORIES = new Set(['DRINKING_WATER', 'MEDICAL_KITS']);

export interface AutonomyPlanSnapshot {
  isSimulatedIncident: boolean;
  planExpiresAt: Date;
  allocatedResources: Array<{ category: string; quantity: number }>;
  unmetDemand: Array<{ category: string; requestedQuantity: number; unmetQuantity: number }>;
  vehicleAssignments: Array<{ assignedWeightKg: number; maxWeightKg: number }>;
  routeCandidates: Array<{ isFeasible?: boolean }>;
}

export interface AutonomyCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface AutonomyDecision {
  mode: AutonomyMode;
  autoExecute: boolean;
  checks: AutonomyCheck[];
  summary: string;
  evaluatedAt: string;
}

function coverage(
  allocated: AutonomyPlanSnapshot['allocatedResources'],
  unmet: AutonomyPlanSnapshot['unmetDemand'],
  filter: (category: string) => boolean
): number {
  const categories = new Set([
    ...allocated.map((item) => item.category),
    ...unmet.map((item) => item.category),
  ].filter(filter));
  if (categories.size === 0) return 1;

  // Compare each category separately so liters of water are never added to
  // medical kits or food packets when computing a coverage percentage.
  const categoryCoverage = [...categories].map((category) => {
    const allocatedQty = allocated
      .filter((item) => item.category === category)
      .reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
    const unmetQty = unmet
      .filter((item) => item.category === category)
      .reduce((sum, item) => sum + Math.max(0, item.unmetQuantity), 0);
    const requested = allocatedQty + unmetQty;
    return requested === 0 ? 1 : allocatedQty / requested;
  });
  return categoryCoverage.reduce((sum, value) => sum + value, 0) / categoryCoverage.length;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function evaluateAutonomy(
  plan: AutonomyPlanSnapshot,
  requestedMode: AutonomyMode,
  policy: AutonomyPolicy = DEFAULT_AUTONOMY_POLICY,
  now: Date = new Date()
): AutonomyDecision {
  const lifeCritical = coverage(plan.allocatedResources, plan.unmetDemand, (c) => LIFE_CRITICAL_CATEGORIES.has(c));
  const overall = coverage(plan.allocatedResources, plan.unmetDemand, () => true);
  const worstUtilization = plan.vehicleAssignments.reduce(
    (max, v) => (v.maxWeightKg > 0 ? Math.max(max, v.assignedWeightKg / v.maxWeightKg) : Number.POSITIVE_INFINITY),
    0
  );
  const infeasibleRoutes = plan.routeCandidates.filter((r) => r.isFeasible === false).length;

  const checks: AutonomyCheck[] = [
    {
      id: 'has-allocations',
      label: 'Supplies allocated',
      passed: plan.allocatedResources.length > 0,
      detail: `${plan.allocatedResources.length} allocation line(s) in plan`,
    },
    {
      id: 'has-vehicles',
      label: 'Vehicles assigned',
      passed: plan.vehicleAssignments.length > 0,
      detail: `${plan.vehicleAssignments.length} vehicle assignment(s)`,
    },
    {
      id: 'vehicle-capacity',
      label: 'No vehicle overloaded',
      passed: plan.vehicleAssignments.length > 0 && worstUtilization <= policy.maxVehicleUtilization,
      detail: `Peak load ${Number.isFinite(worstUtilization) ? pct(worstUtilization) : 'invalid'} (limit ${pct(policy.maxVehicleUtilization)})`,
    },
    {
      id: 'safe-routes',
      label: 'All routes hazard-validated',
      passed: plan.routeCandidates.length > 0 && infeasibleRoutes === 0,
      detail: plan.routeCandidates.length === 0
        ? 'No route candidates were available'
        : infeasibleRoutes === 0 ? 'All candidate routes pass hazard checks' : `${infeasibleRoutes} route(s) infeasible`,
    },
    {
      id: 'life-critical-coverage',
      label: 'Water & medical coverage',
      passed: lifeCritical >= policy.minLifeCriticalCoverage,
      detail: `${pct(lifeCritical)} covered (minimum ${pct(policy.minLifeCriticalCoverage)})`,
    },
    {
      id: 'overall-coverage',
      label: 'Overall demand coverage',
      passed: overall >= policy.minOverallCoverage,
      detail: `${pct(overall)} covered (minimum ${pct(policy.minOverallCoverage)})`,
    },
    {
      id: 'plan-fresh',
      label: 'Plan not expired',
      passed: plan.planExpiresAt.getTime() > now.getTime(),
      detail: `Expires ${plan.planExpiresAt.toISOString()}`,
    },
    {
      id: 'incident-scope',
      label: 'Incident within autonomy scope',
      passed: plan.isSimulatedIncident || policy.allowRealIncidents,
      detail: plan.isSimulatedIncident
        ? 'Simulated scenario — autonomy permitted'
        : 'Real incident — autonomy requires policy opt-in',
    },
  ];

  const allPassed = checks.every((c) => c.passed);
  const autoExecute = requestedMode === 'BOUNDED_AUTONOMY' && allPassed;
  const failed = checks.filter((c) => !c.passed);

  let summary: string;
  if (requestedMode === 'HUMAN_IN_THE_LOOP') {
    summary = 'Human-in-the-loop mode: plan queued for coordinator approval.';
  } else if (autoExecute) {
    summary = `All ${checks.length} guardrails passed — bounded autonomy executed this simulated plan and created dispatch-ready deliveries.`;
  } else {
    summary = `Escalated to human: ${failed.map((c) => `${c.label} (${c.detail})`).join('; ')}.`;
  }

  return { mode: requestedMode, autoExecute, checks, summary, evaluatedAt: now.toISOString() };
}
