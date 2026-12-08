import { describe, it, expect } from 'vitest';
import { RoadHazardStatus, SeverityLevel, SupplyCategory } from '@resqnet/shared-contracts';
import { runDeterministicAllocation } from '../src/modules/optimization/deterministic-optimizer';

describe('Optimization Engine Performance Benchmarks', () => {
  it('allocates 20 affected zones across 50 inventory batches, 20 vehicles, and 30 road segments in under 50ms', () => {
    const zones = Array.from({ length: 20 }, (_, i) => ({
      id: `z-${i}`,
      name: `Zone ${i}`,
      latitude: 17.3 + i * 0.01,
      longitude: 78.4 + i * 0.01,
      affectedPopulation: 200 + i * 50,
      severity: i % 3 === 0 ? SeverityLevel.CRITICAL : SeverityLevel.HIGH,
      urgencyScore: 0.7,
      accessVulnerability: 0.6,
    }));

    const categories = Object.values(SupplyCategory);
    const inventory = Array.from({ length: 50 }, (_, i) => ({
      id: `inv-${i}`,
      warehouseId: `wh-${i % 5}`,
      warehouseName: `Warehouse ${i % 5}`,
      warehouseLat: 17.35 + (i % 5) * 0.03,
      warehouseLng: 78.45 + (i % 5) * 0.03,
      warehouseAvailable: true,
      sku: `SKU-${i}`,
      name: `Supply ${i}`,
      category: categories[i % categories.length],
      unit: 'units',
      unitWeightKg: 1.2,
      quantityOnHand: 5000,
      quantityReserved: 200,
      expiresAt: null,
      isExpired: false,
    }));

    const vehicles = Array.from({ length: 20 }, (_, i) => ({
      id: `veh-${i}`,
      registrationNo: `TS-09-P-${i}`,
      name: `Truck ${i}`,
      maxWeightKg: 8000,
      warehouseId: `wh-${i % 5}`,
      driverId: `drv-${i}`,
      status: 'AVAILABLE',
      waterFordingCapable: i % 2 === 0,
    }));

    const roadSegments = Array.from({ length: 30 }, (_, i) => ({
      id: `rd-${i}`,
      code: `RD-${i}`,
      name: `Road ${i}`,
      hazardStatus: i % 4 === 0 ? RoadHazardStatus.FLOODED : RoadHazardStatus.VERIFIED_OPEN,
      severity: SeverityLevel.HIGH,
      startLatitude: 17.32 + i * 0.005,
      startLongitude: 78.42 + i * 0.005,
      endLatitude: 17.33 + i * 0.005,
      endLongitude: 78.43 + i * 0.005,
      expiresAt: null,
    }));

    const start = performance.now();
    const result = runDeterministicAllocation({ zones, inventory, vehicles, roadSegments });
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(50);
    expect(result.allocatedResources.length).toBeGreaterThan(0);
    expect(result.vehicleAssignments.length).toBeLessThanOrEqual(20);
  });
});
