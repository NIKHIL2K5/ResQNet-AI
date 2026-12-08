import { describe, it, expect } from 'vitest';
import {
  RoadHazardStatus,
  SeverityLevel,
  SupplyCategory,
} from '@resqnet/shared-contracts';
import {
  calculateDemandForZone,
  computeZonePriorityScores,
  DEFAULT_PLANNING_CONFIG,
  runDeterministicAllocation,
} from '../src/modules/optimization/deterministic-optimizer';

describe('Deterministic Resource & Fleet Optimization Engine', () => {
  it('computes zero demand for zero population and clamps negative population safely', () => {
    const zero = calculateDemandForZone(0, DEFAULT_PLANNING_CONFIG);
    const neg = calculateDemandForZone(-500, DEFAULT_PLANNING_CONFIG);
    expect(zero[SupplyCategory.DRINKING_WATER].quantity).toBe(0);
    expect(neg[SupplyCategory.DRINKING_WATER].quantity).toBe(0);
  });

  it('excludes expired inventory and unavailable warehouses, and prevents vehicle overloading & double booking', () => {
    const now = new Date();
    const past = new Date(now.getTime() - 86400000);
    const future = new Date(now.getTime() + 86400000 * 30);

    const result = runDeterministicAllocation({
      zones: [
        {
          id: 'z1',
          name: 'Uppal',
          latitude: 17.4018,
          longitude: 78.5602,
          affectedPopulation: 500,
          severity: SeverityLevel.CRITICAL,
          urgencyScore: 0.9,
          accessVulnerability: 0.85,
        },
        {
          id: 'z2',
          name: 'LB Nagar',
          latitude: 17.3457,
          longitude: 78.5522,
          affectedPopulation: 400,
          severity: SeverityLevel.HIGH,
          urgencyScore: 0.75,
          accessVulnerability: 0.7,
        },
      ],
      inventory: [
        {
          id: 'inv-expired',
          warehouseId: 'wh1',
          warehouseName: 'East Depot',
          warehouseLat: 17.4326,
          warehouseLng: 78.5542,
          warehouseAvailable: true,
          sku: 'WTR-1',
          name: 'Expired Water',
          category: SupplyCategory.DRINKING_WATER,
          unit: 'liters',
          unitWeightKg: 1,
          quantityOnHand: 5000,
          quantityReserved: 0,
          expiresAt: past,
          isExpired: true,
        },
        {
          id: 'inv-unavail-wh',
          warehouseId: 'wh2',
          warehouseName: 'Offline Depot',
          warehouseLat: 17.2584,
          warehouseLng: 78.4294,
          warehouseAvailable: false,
          sku: 'WTR-2',
          name: 'Offline Water',
          category: SupplyCategory.DRINKING_WATER,
          unit: 'liters',
          unitWeightKg: 1,
          quantityOnHand: 5000,
          quantityReserved: 0,
          expiresAt: future,
          isExpired: false,
        },
        {
          id: 'inv-valid',
          warehouseId: 'wh1',
          warehouseName: 'East Depot',
          warehouseLat: 17.4326,
          warehouseLng: 78.5542,
          warehouseAvailable: true,
          sku: 'WTR-3',
          name: 'Valid Water',
          category: SupplyCategory.DRINKING_WATER,
          unit: 'liters',
          unitWeightKg: 1,
          quantityOnHand: 1000,
          quantityReserved: 200,
          expiresAt: future,
          isExpired: false,
        },
      ],
      vehicles: [
        {
          id: 'veh-1',
          registrationNo: 'TS-09-01',
          name: 'Small Truck',
          maxWeightKg: 600,
          warehouseId: 'wh1',
          driverId: 'drv-1',
          status: 'AVAILABLE',
          waterFordingCapable: true,
        },
      ],
      roadSegments: [
        {
          id: 'rd-blocked',
          code: 'RD-1',
          name: 'Flooded Causeway',
          hazardStatus: RoadHazardStatus.FLOODED,
          severity: SeverityLevel.CRITICAL,
          startLatitude: 17.41,
          startLongitude: 78.555,
          endLatitude: 17.42,
          endLongitude: 78.556,
          expiresAt: future,
        },
      ],
      now,
    });

    // Must never allocate from expired or unavailable warehouse
    expect(result.allocatedResources.every((a) => a.inventoryItemId === 'inv-valid')).toBe(true);
    // Available is 800, vehicle cap is 600kg -> allocated weight must not exceed 600kg
    const totalAllocQty = result.allocatedResources.reduce((s, a) => s + a.quantity, 0);
    expect(totalAllocQty).toBeLessThanOrEqual(600);
    // Single vehicle cannot be double-booked across 2 zones
    expect(result.vehicleAssignments.length).toBeLessThanOrEqual(1);
    // Unmet demand must be reported
    expect(result.unmetDemand.length).toBeGreaterThan(0);
    // Blocked/flooded road must be excluded
    expect(result.excludedRoads.some((r) => r.id === 'rd-blocked')).toBe(true);
    // Partial allocation status
    expect(result.optimizationStatus).toBe('PARTIAL_ALLOCATION');
  });

  it('handles zero available vehicles gracefully', () => {
    const res = runDeterministicAllocation({
      zones: [
        {
          id: 'z1',
          name: 'Uppal',
          latitude: 17.4,
          longitude: 78.56,
          affectedPopulation: 100,
          severity: SeverityLevel.HIGH,
          urgencyScore: 0.8,
          accessVulnerability: 0.7,
        },
      ],
      inventory: [
        {
          id: 'i1',
          warehouseId: 'wh1',
          warehouseName: 'East',
          warehouseLat: 17.43,
          warehouseLng: 78.55,
          warehouseAvailable: true,
          sku: 'WTR',
          name: 'Water',
          category: SupplyCategory.DRINKING_WATER,
          unit: 'liters',
          unitWeightKg: 1,
          quantityOnHand: 500,
          quantityReserved: 0,
          expiresAt: null,
          isExpired: false,
        },
      ],
      vehicles: [],
      roadSegments: [],
    });

    expect(res.optimizationStatus).toBe('NO_RESOURCES');
    expect(res.allocatedResources).toHaveLength(0);
    expect(res.unmetDemand.length).toBeGreaterThan(0);
  });

  it('ranks zones deterministically by configured priority weights', () => {
    const scored = computeZonePriorityScores([
      {
        id: 'low',
        name: 'Low Zone',
        latitude: 17.4,
        longitude: 78.5,
        affectedPopulation: 100,
        severity: SeverityLevel.LOW,
        urgencyScore: 0.2,
        accessVulnerability: 0.2,
      },
      {
        id: 'high',
        name: 'Critical Zone',
        latitude: 17.4,
        longitude: 78.56,
        affectedPopulation: 900,
        severity: SeverityLevel.CRITICAL,
        urgencyScore: 0.95,
        accessVulnerability: 0.9,
      },
    ]);
    expect(scored[0].id).toBe('high');
    expect(scored[0].priorityScore).toBeGreaterThan(scored[1].priorityScore);
  });
});
