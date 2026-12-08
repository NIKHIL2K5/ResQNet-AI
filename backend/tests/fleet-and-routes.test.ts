import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RoadHazardStatus, SeverityLevel, SupplyCategory, VehicleStatus } from '@resqnet/shared-contracts';
import { fleetService } from '../src/modules/fleet/fleet.service';
import { fleetRepository } from '../src/modules/fleet/fleet.repository';
import { evaluateRoadHazardsBetween, runDeterministicAllocation } from '../src/modules/optimization/deterministic-optimizer';

describe('Fleet GPS, Breakdown & Road Hazard Edge Cases', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('classifies vehicles accurately as LIVE, STALE_GPS, or MISSING_GPS', async () => {
    const now = Date.now();
    vi.spyOn(fleetRepository, 'findAll').mockResolvedValue([
      { id: 'v1', lastGpsUpdateAt: new Date(now - 5 * 60_000) },
      { id: 'v2', lastGpsUpdateAt: new Date(now - 45 * 60_000) },
      { id: 'v3', lastGpsUpdateAt: null },
    ] as any);

    const list = await fleetService.list();
    expect(list.find((v) => v.id === 'v1')?.gpsStatus).toBe('LIVE');
    expect(list.find((v) => v.id === 'v2')?.gpsStatus).toBe('STALE_GPS');
    expect(list.find((v) => v.id === 'v3')?.gpsStatus).toBe('MISSING_GPS');
  });

  it('excludes vehicles in MAINTENANCE or OUT_OF_SERVICE from allocation', () => {
    const res = runDeterministicAllocation({
      zones: [
        {
          id: 'z1',
          name: 'Uppal',
          latitude: 17.4018,
          longitude: 78.5602,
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
          warehouseName: 'East Depot',
          warehouseLat: 17.4326,
          warehouseLng: 78.5542,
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
      vehicles: [
        {
          id: 'v-broken',
          registrationNo: 'TS-09-BRK',
          name: 'Broken Truck',
          maxWeightKg: 5000,
          warehouseId: 'wh1',
          driverId: 'd1',
          status: VehicleStatus.MAINTENANCE,
          waterFordingCapable: true,
        },
        {
          id: 'v-oos',
          registrationNo: 'TS-09-OOS',
          name: 'Out of Service Truck',
          maxWeightKg: 5000,
          warehouseId: 'wh1',
          driverId: 'd2',
          status: VehicleStatus.OUT_OF_SERVICE,
          waterFordingCapable: true,
        },
      ],
      roadSegments: [],
    });

    expect(res.optimizationStatus).toBe('NO_RESOURCES');
    expect(res.vehicleAssignments).toHaveLength(0);
  });

  it('flags UNKNOWN and expired road segments as warnings and excludes BLOCKED/FLOODED roads', () => {
    const now = new Date();
    const expired = new Date(now.getTime() - 3600_000);
    const future = new Date(now.getTime() + 3600_000);

    const evalRes = evaluateRoadHazardsBetween(
      17.43,
      78.55,
      17.40,
      78.56,
      [
        {
          id: 'r1',
          code: 'RD-FLOOD',
          name: 'Flooded Underpass',
          hazardStatus: RoadHazardStatus.FLOODED,
          severity: SeverityLevel.CRITICAL,
          startLatitude: 17.41,
          startLongitude: 78.55,
          endLatitude: 17.42,
          endLongitude: 78.56,
          expiresAt: future,
        },
        {
          id: 'r2',
          code: 'RD-UNK',
          name: 'Unverified Culvert',
          hazardStatus: RoadHazardStatus.UNKNOWN,
          severity: SeverityLevel.MODERATE,
          startLatitude: 17.415,
          startLongitude: 78.552,
          endLatitude: 17.418,
          endLongitude: 78.558,
          expiresAt: future,
        },
        {
          id: 'r3',
          code: 'RD-STALE',
          name: 'Stale Open Road',
          hazardStatus: RoadHazardStatus.VERIFIED_OPEN,
          severity: SeverityLevel.LOW,
          startLatitude: 17.412,
          startLongitude: 78.553,
          endLatitude: 17.416,
          endLongitude: 78.557,
          expiresAt: expired,
        },
      ],
      now
    );

    expect(evalRes.excludedRoads.map((r) => r.code)).toContain('RD-FLOOD');
    expect(evalRes.warnings.map((w) => w.code)).toContain('RD-UNK');
    expect(evalRes.warnings.map((w) => w.code)).toContain('RD-STALE');
  });
});
