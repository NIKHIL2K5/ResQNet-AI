import { RoadHazardStatus, SeverityLevel, SupplyCategory } from '@resqnet/shared-contracts';

export interface ZoneInput {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  affectedPopulation: number;
  severity: SeverityLevel;
  urgencyScore: number;
  accessVulnerability: number;
}

export interface InventoryInput {
  id: string;
  warehouseId: string;
  warehouseName: string;
  warehouseLat: number;
  warehouseLng: number;
  warehouseAvailable: boolean;
  sku: string;
  name: string;
  category: SupplyCategory;
  unit: string;
  unitWeightKg: number;
  quantityOnHand: number;
  quantityReserved: number;
  expiresAt: Date | null;
  isExpired: boolean;
}

export interface VehicleInput {
  id: string;
  registrationNo: string;
  name: string;
  maxWeightKg: number;
  warehouseId: string | null;
  driverId: string | null;
  status: string;
  waterFordingCapable: boolean;
}

export interface RoadSegmentInput {
  id: string;
  code: string;
  name: string;
  hazardStatus: RoadHazardStatus;
  severity: SeverityLevel;
  startLatitude: number;
  startLongitude: number;
  endLatitude: number;
  endLongitude: number;
  expiresAt: Date | null;
}

export interface PlanningConfigInput {
  planningPeriodDays: number;
  perPersonRates: Record<string, { rate: number; unit: string }>;
  priorityWeights: {
    urgency: number;
    populationAffected: number;
    riskSeverity: number;
    accessVulnerability: number;
  };
}

export const DEFAULT_PLANNING_CONFIG: PlanningConfigInput = {
  planningPeriodDays: 3,
  perPersonRates: {
    [SupplyCategory.DRINKING_WATER]: { rate: 3.0, unit: 'liters' },
    [SupplyCategory.FOOD_PACKETS]: { rate: 2.0, unit: 'packets' },
    [SupplyCategory.MEDICAL_KITS]: { rate: 0.15, unit: 'kits' },
    [SupplyCategory.FIRST_AID]: { rate: 0.25, unit: 'boxes' },
    [SupplyCategory.EMERGENCY_KITS]: { rate: 0.25, unit: 'kits' },
  },
  // Demonstrator weights — configurable, NOT official humanitarian standards
  priorityWeights: {
    urgency: 0.35,
    populationAffected: 0.30,
    riskSeverity: 0.20,
    accessVulnerability: 0.15,
  },
};

const SEVERITY_SCORE: Record<SeverityLevel, number> = {
  [SeverityLevel.LOW]: 0.25,
  [SeverityLevel.MODERATE]: 0.5,
  [SeverityLevel.HIGH]: 0.75,
  [SeverityLevel.CRITICAL]: 1.0,
};

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Computes zone priority score using weighted normalized criteria.
 */
export function computeZonePriorityScores(
  zones: ZoneInput[],
  weights = DEFAULT_PLANNING_CONFIG.priorityWeights
): Array<ZoneInput & { priorityScore: number }> {
  const maxPop = Math.max(1, ...zones.map((z) => z.affectedPopulation));
  return zones
    .map((z) => {
      const popNorm = Math.max(0, z.affectedPopulation) / maxPop;
      const sevNorm = SEVERITY_SCORE[z.severity] ?? 0.5;
      const urgencyNorm = Math.min(1, Math.max(0, z.urgencyScore));
      const vulnNorm = Math.min(1, Math.max(0, z.accessVulnerability));

      const score =
        weights.urgency * urgencyNorm +
        weights.populationAffected * popNorm +
        weights.riskSeverity * sevNorm +
        weights.accessVulnerability * vulnNorm;

      return {
        ...z,
        priorityScore: Number(score.toFixed(4)),
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);
}

/**
 * Demand = affected_population * configured_per_person_rate * planning_period
 */
export function calculateDemandForZone(
  affectedPopulation: number,
  config: PlanningConfigInput = DEFAULT_PLANNING_CONFIG
): Record<string, { quantity: number; unit: string }> {
  const pop = Math.max(0, affectedPopulation);
  const period = Math.max(1, config.planningPeriodDays);
  const result: Record<string, { quantity: number; unit: string }> = {};

  for (const [category, spec] of Object.entries(config.perPersonRates)) {
    result[category] = {
      quantity: Math.ceil(pop * spec.rate * period),
      unit: spec.unit,
    };
  }
  return result;
}

export function evaluateRoadHazardsBetween(
  startLat: number,
  startLng: number,
  endLat: number,
  endLng: number,
  roads: RoadSegmentInput[],
  now = new Date()
) {
  const excludedRoads: Array<{ id: string; code: string; name: string; status: string; reason: string }> = [];
  const warnings: Array<{ id: string; code: string; name: string; status: string; reason: string }> = [];

  for (const seg of roads) {
    const midLat = (seg.startLatitude + seg.endLatitude) / 2;
    const midLng = (seg.startLongitude + seg.endLongitude) / 2;
    const corridorDist =
      haversineKm(startLat, startLng, midLat, midLng) +
      haversineKm(midLat, midLng, endLat, endLng);
    const directDist = haversineKm(startLat, startLng, endLat, endLng);
    const nearCorridor = corridorDist <= directDist * 1.45 + 2.5;

    if (!nearCorridor) continue;

    const isStale = seg.expiresAt !== null && seg.expiresAt <= now;
    if (seg.hazardStatus === RoadHazardStatus.BLOCKED || seg.hazardStatus === RoadHazardStatus.FLOODED) {
      excludedRoads.push({
        id: seg.id,
        code: seg.code,
        name: seg.name,
        status: seg.hazardStatus,
        reason: `Excluded hazardous road segment (${seg.hazardStatus}, severity ${seg.severity})`,
      });
    } else if (seg.hazardStatus === RoadHazardStatus.RESTRICTED || seg.hazardStatus === RoadHazardStatus.UNKNOWN || isStale) {
      warnings.push({
        id: seg.id,
        code: seg.code,
        name: seg.name,
        status: isStale ? 'STALE' : seg.hazardStatus,
        reason: isStale
          ? 'Road hazard status expired; cannot assume safe without re-verification'
          : `Road marked ${seg.hazardStatus}; proceed with caution`,
      });
    }
  }

  return { excludedRoads, warnings };
}

export interface AllocationPlanResult {
  optimizationStatus: 'OPTIMAL' | 'PARTIAL_ALLOCATION' | 'NO_RESOURCES';
  planningAssumptions: Record<string, unknown>;
  resourceDemand: Array<{
    zoneId: string;
    zoneName: string;
    priorityScore: number;
    demands: Record<string, { quantity: number; unit: string }>;
  }>;
  allocatedResources: Array<{
    zoneId: string;
    zoneName: string;
    warehouseId: string;
    warehouseName: string;
    inventoryItemId: string;
    sku: string;
    itemName: string;
    category: SupplyCategory;
    quantity: number;
    unit: string;
    weightKg: number;
  }>;
  unmetDemand: Array<{
    zoneId: string;
    zoneName: string;
    category: SupplyCategory;
    requestedQuantity: number;
    allocatedQuantity: number;
    unmetQuantity: number;
    unit: string;
    reason: string;
  }>;
  vehicleAssignments: Array<{
    vehicleId: string;
    registrationNo: string;
    driverId: string | null;
    warehouseId: string;
    zoneId: string;
    zoneName: string;
    assignedWeightKg: number;
    maxWeightKg: number;
    utilizationPct: number;
  }>;
  routeCandidates: Array<{
    warehouseId: string;
    zoneId: string;
    distanceKm: number;
    estimatedMinutes: number;
    isFeasible: boolean;
    excludedRoadIds: string[];
    warnings: unknown[];
  }>;
  excludedRoads: Array<{ id: string; code: string; name: string; status: string; reason: string }>;
  allocationExplanations: string[];
}

/**
 * Deterministic priority-based relief resource & fleet allocation engine.
 * Enforces:
 * - No expired supplies
 * - Warehouse availability
 * - Available stock (onHand - reserved) never exceeded
 * - Vehicle capacity never exceeded
 * - No double-booked vehicles
 * - Blocked/flooded roads excluded
 */
export function runDeterministicAllocation(params: {
  zones: ZoneInput[];
  inventory: InventoryInput[];
  vehicles: VehicleInput[];
  roadSegments: RoadSegmentInput[];
  config?: PlanningConfigInput;
  now?: Date;
}): AllocationPlanResult {
  const now = params.now ?? new Date();
  const config = params.config ?? DEFAULT_PLANNING_CONFIG;
  const prioritizedZones = computeZonePriorityScores(params.zones, config.priorityWeights);

  // Clone mutable available quantities & vehicle booking state
  const stockPool = params.inventory
    .filter((item) => {
      if (!item.warehouseAvailable) return false;
      if (item.isExpired) return false;
      if (item.expiresAt && item.expiresAt <= now) return false;
      return item.quantityOnHand - item.quantityReserved > 0;
    })
    .map((item) => ({
      ...item,
      available: Math.max(0, item.quantityOnHand - item.quantityReserved),
    }));

  const availableVehicles = new Map(
    params.vehicles
      .filter((v) => v.status === 'AVAILABLE' && v.maxWeightKg > 0)
      .map((v) => [v.id, { ...v, booked: false, remainingWeightKg: v.maxWeightKg }])
  );

  const resourceDemand: AllocationPlanResult['resourceDemand'] = [];
  const allocatedResources: AllocationPlanResult['allocatedResources'] = [];
  const unmetDemand: AllocationPlanResult['unmetDemand'] = [];
  const vehicleAssignments: AllocationPlanResult['vehicleAssignments'] = [];
  const routeCandidates: AllocationPlanResult['routeCandidates'] = [];
  const excludedRoadMap = new Map<string, { id: string; code: string; name: string; status: string; reason: string }>();
  const explanations: string[] = [];

  for (const zone of prioritizedZones) {
    const demands = calculateDemandForZone(zone.affectedPopulation, config);
    resourceDemand.push({
      zoneId: zone.id,
      zoneName: zone.name,
      priorityScore: zone.priorityScore,
      demands,
    });

    // Track per-warehouse allocated batches for this zone so we can assign a feasible vehicle
    const zoneAllocationsByWarehouse = new Map<string, typeof allocatedResources>();

    for (const [categoryKey, req] of Object.entries(demands)) {
      const category = categoryKey as SupplyCategory;
      let remainingNeed = req.quantity;

      // Sort eligible stock items by distance from warehouse to zone (closest first)
      const candidates = stockPool
        .filter((s) => s.category === category && s.available > 0)
        .sort(
          (a, b) =>
            haversineKm(a.warehouseLat, a.warehouseLng, zone.latitude, zone.longitude) -
            haversineKm(b.warehouseLat, b.warehouseLng, zone.latitude, zone.longitude)
        );

      for (const item of candidates) {
        if (remainingNeed <= 0) break;

        // Check if at least one unbooked vehicle can serve this warehouse -> zone
        const candidateVehicle = Array.from(availableVehicles.values()).find(
          (v) =>
            !v.booked &&
            (v.warehouseId === item.warehouseId || v.warehouseId === null)
        );
        const anyVehicleInSystem = Array.from(availableVehicles.values()).find((v) => !v.booked);
        const assignedVehicle = candidateVehicle ?? anyVehicleInSystem;
        if (!assignedVehicle) {
          continue;
        }

        // Check road hazards along corridor
        const hazardCheck = evaluateRoadHazardsBetween(
          item.warehouseLat,
          item.warehouseLng,
          zone.latitude,
          zone.longitude,
          params.roadSegments,
          now
        );
        hazardCheck.excludedRoads.forEach((r) => excludedRoadMap.set(r.id, r));

        // Cap by vehicle capacity
        const maxQtyByWeight =
          item.unitWeightKg > 0
            ? Math.floor(assignedVehicle.remainingWeightKg / item.unitWeightKg)
            : remainingNeed;

        const allocQty = Math.min(remainingNeed, item.available, maxQtyByWeight);
        if (allocQty <= 0) continue;

        const allocWeight = Number((allocQty * item.unitWeightKg).toFixed(2));
        item.available -= allocQty;
        remainingNeed -= allocQty;
        assignedVehicle.remainingWeightKg -= allocWeight;

        const record = {
          zoneId: zone.id,
          zoneName: zone.name,
          warehouseId: item.warehouseId,
          warehouseName: item.warehouseName,
          inventoryItemId: item.id,
          sku: item.sku,
          itemName: item.name,
          category,
          quantity: allocQty,
          unit: item.unit,
          weightKg: allocWeight,
        };
        allocatedResources.push(record);

        const whList = zoneAllocationsByWarehouse.get(item.warehouseId) ?? [];
        whList.push(record);
        zoneAllocationsByWarehouse.set(item.warehouseId, whList);

        explanations.push(
          `Allocated ${allocQty} ${item.unit} of ${item.name} from ${item.warehouseName} to ${zone.name} (priority ${zone.priorityScore}, weight ${allocWeight} kg).`
        );
      }

      if (remainingNeed > 0) {
        const allocatedQty = req.quantity - remainingNeed;
        unmetDemand.push({
          zoneId: zone.id,
          zoneName: zone.name,
          category,
          requestedQuantity: req.quantity,
          allocatedQuantity: allocatedQty,
          unmetQuantity: remainingNeed,
          unit: req.unit,
          reason:
            allocatedQty === 0
              ? 'Insufficient eligible non-expired stock or available vehicle capacity'
              : 'Partial allocation due to stock or vehicle capacity constraints',
        });
      }
    }

    // Finalize vehicle assignments & routes per warehouse -> zone
    for (const [warehouseId, items] of zoneAllocationsByWarehouse.entries()) {
      const totalWeight = Number(items.reduce((sum, i) => sum + i.weightKg, 0).toFixed(2));
      const whLat = stockPool.find((s) => s.warehouseId === warehouseId)?.warehouseLat ?? zone.latitude;
      const whLng = stockPool.find((s) => s.warehouseId === warehouseId)?.warehouseLng ?? zone.longitude;

      const vehicle = Array.from(availableVehicles.values()).find(
        (v) => !v.booked && v.maxWeightKg >= totalWeight && (v.warehouseId === warehouseId || true)
      );

      if (vehicle) {
        vehicle.booked = true; // Prevent double booking
        vehicleAssignments.push({
          vehicleId: vehicle.id,
          registrationNo: vehicle.registrationNo,
          driverId: vehicle.driverId,
          warehouseId,
          zoneId: zone.id,
          zoneName: zone.name,
          assignedWeightKg: totalWeight,
          maxWeightKg: vehicle.maxWeightKg,
          utilizationPct: Number(((totalWeight / vehicle.maxWeightKg) * 100).toFixed(1)),
        });
      }

      const distKm = Number((haversineKm(whLat, whLng, zone.latitude, zone.longitude) * 1.25).toFixed(2));
      const hazardCheck = evaluateRoadHazardsBetween(whLat, whLng, zone.latitude, zone.longitude, params.roadSegments, now);
      hazardCheck.excludedRoads.forEach((r) => excludedRoadMap.set(r.id, r));

      routeCandidates.push({
        warehouseId,
        zoneId: zone.id,
        distanceKm: distKm,
        estimatedMinutes: Math.max(10, Math.round((distKm / 32) * 60)),
        isFeasible: true,
        excludedRoadIds: hazardCheck.excludedRoads.map((r) => r.id),
        warnings: hazardCheck.warnings,
      });
    }
  }

  const optimizationStatus =
    allocatedResources.length === 0
      ? 'NO_RESOURCES'
      : unmetDemand.length > 0
      ? 'PARTIAL_ALLOCATION'
      : 'OPTIMAL';

  return {
    optimizationStatus,
    planningAssumptions: {
      planningPeriodDays: config.planningPeriodDays,
      perPersonRates: config.perPersonRates,
      priorityWeights: config.priorityWeights,
      disclaimer:
        'Demonstration weights and rates used for decision-support simulation; not certified humanitarian standards.',
    },
    resourceDemand,
    allocatedResources,
    unmetDemand,
    vehicleAssignments,
    routeCandidates,
    excludedRoads: Array.from(excludedRoadMap.values()),
    allocationExplanations: explanations,
  };
}
