import { describe, expect, it } from 'vitest';
import { AutonomyPlanSnapshot, evaluateAutonomy } from '../src/modules/autonomy/autonomy-governor';

const eligiblePlan = (): AutonomyPlanSnapshot => ({
  isSimulatedIncident: true,
  planExpiresAt: new Date(Date.now() + 60_000),
  allocatedResources: [
    { category: 'DRINKING_WATER', quantity: 800 },
    { category: 'MEDICAL_KITS', quantity: 8 },
    { category: 'FOOD_PACKETS', quantity: 60 },
  ],
  unmetDemand: [
    { category: 'DRINKING_WATER', requestedQuantity: 1000, unmetQuantity: 200 },
    { category: 'MEDICAL_KITS', requestedQuantity: 10, unmetQuantity: 2 },
    { category: 'FOOD_PACKETS', requestedQuantity: 100, unmetQuantity: 40 },
  ],
  vehicleAssignments: [{ assignedWeightKg: 800, maxWeightKg: 1000 }],
  routeCandidates: [{ isFeasible: true }],
});

describe('bounded autonomy governor', () => {
  it('keeps human-in-the-loop mode from auto-executing an otherwise eligible plan', () => {
    const decision = evaluateAutonomy(eligiblePlan(), 'HUMAN_IN_THE_LOOP');

    expect(decision.autoExecute).toBe(false);
    expect(decision.checks.every((check) => check.passed)).toBe(true);
    expect(decision.summary).toContain('Human-in-the-loop');
  });

  it('allows a simulated plan only when every bounded-autonomy guardrail passes', () => {
    const decision = evaluateAutonomy(eligiblePlan(), 'BOUNDED_AUTONOMY');

    expect(decision.autoExecute).toBe(true);
    expect(decision.checks).toHaveLength(8);
    expect(decision.summary).toContain('bounded autonomy executed');
  });

  it('escalates real incidents to a human coordinator', () => {
    const plan = { ...eligiblePlan(), isSimulatedIncident: false };
    const decision = evaluateAutonomy(plan, 'BOUNDED_AUTONOMY');

    expect(decision.autoExecute).toBe(false);
    expect(decision.checks.find((check) => check.id === 'incident-scope')?.passed).toBe(false);
    expect(decision.summary).toContain('Escalated to human');
  });

  it('fails closed when critical supply coverage is below threshold', () => {
    const plan = eligiblePlan();
    plan.allocatedResources = [
      { category: 'DRINKING_WATER', quantity: 400 },
      { category: 'MEDICAL_KITS', quantity: 4 },
      { category: 'FOOD_PACKETS', quantity: 60 },
    ];
    plan.unmetDemand = [
      { category: 'DRINKING_WATER', requestedQuantity: 1000, unmetQuantity: 600 },
      { category: 'MEDICAL_KITS', requestedQuantity: 10, unmetQuantity: 6 },
      { category: 'FOOD_PACKETS', requestedQuantity: 100, unmetQuantity: 40 },
    ];

    const decision = evaluateAutonomy(plan, 'BOUNDED_AUTONOMY');

    expect(decision.autoExecute).toBe(false);
    expect(decision.checks.find((check) => check.id === 'life-critical-coverage')?.passed).toBe(false);
  });

  it('fails closed for overloaded vehicles and infeasible routes', () => {
    const plan = eligiblePlan();
    plan.vehicleAssignments[0].assignedWeightKg = 951;
    plan.routeCandidates[0].isFeasible = false;

    const decision = evaluateAutonomy(plan, 'BOUNDED_AUTONOMY');

    expect(decision.autoExecute).toBe(false);
    expect(decision.checks.find((check) => check.id === 'vehicle-capacity')?.passed).toBe(false);
    expect(decision.checks.find((check) => check.id === 'safe-routes')?.passed).toBe(false);
  });

  it('fails closed for expired plans, empty allocations, missing vehicles, and missing routes', () => {
    const plan = eligiblePlan();
    plan.planExpiresAt = new Date(Date.now() - 1);
    plan.allocatedResources = [];
    plan.vehicleAssignments = [];
    plan.routeCandidates = [];

    const decision = evaluateAutonomy(plan, 'BOUNDED_AUTONOMY');

    expect(decision.autoExecute).toBe(false);
    expect(decision.checks.filter((check) => !check.passed).map((check) => check.id)).toEqual([
      'has-allocations',
      'has-vehicles',
      'vehicle-capacity',
      'safe-routes',
      'life-critical-coverage',
      'overall-coverage',
      'plan-fresh',
    ]);
  });
});
