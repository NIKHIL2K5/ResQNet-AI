import { Prisma } from '@prisma/client';
import { NotFoundError } from '../../common/errors';
import { prisma } from '../../config/prisma';
import { fetchOsrmRoute, geocodeNominatim } from '../../integrations/external-apis';
import { evaluateRoadHazardsBetween, haversineKm } from '../optimization/deterministic-optimizer';
import { routesRepository } from './routes.repository';
import { PlanRouteInput } from './routes.types';

export const routesService = {
  async list(reliefPlanId?: string) {
    return routesRepository.findAll(reliefPlanId);
  },

  async geocode(query: string) {
    return geocodeNominatim(query);
  },

  async planRoute(input: PlanRouteInput) {
    const [warehouse, zone, roadSegments, vehicle] = await Promise.all([
      prisma.warehouse.findUnique({ where: { id: input.warehouseId } }),
      prisma.affectedZone.findUnique({ where: { id: input.affectedZoneId } }),
      prisma.roadSegment.findMany(),
      input.vehicleId ? prisma.vehicle.findUnique({ where: { id: input.vehicleId } }) : Promise.resolve(null),
    ]);

    if (!warehouse) throw new NotFoundError('Warehouse');
    if (!zone) throw new NotFoundError('AffectedZone');

    const hazardEval = evaluateRoadHazardsBetween(
      warehouse.latitude,
      warehouse.longitude,
      zone.latitude,
      zone.longitude,
      roadSegments as unknown as Parameters<typeof evaluateRoadHazardsBetween>[4]
    );

    const osrm = await fetchOsrmRoute(warehouse.latitude, warehouse.longitude, zone.latitude, zone.longitude);
    const primaryOsrm = osrm.ok ? osrm.routes[0] : null;
    const fallbackDistKm = Number((haversineKm(warehouse.latitude, warehouse.longitude, zone.latitude, zone.longitude) * 1.25).toFixed(2));

    const geometry = primaryOsrm?.geometryGeoJson ?? {
      type: 'LineString',
      coordinates: [
        [warehouse.longitude, warehouse.latitude],
        [zone.longitude, zone.latitude],
      ],
    };

    // Never consider a road safe solely because OSRM returned a route!
    const isBlockedByAll = hazardEval.excludedRoads.length > 0 && !osrm.ok;
    const isFeasible = !isBlockedByAll && (vehicle ? vehicle.status !== 'OUT_OF_SERVICE' && vehicle.status !== 'MAINTENANCE' : true);

    const route = await routesRepository.create({
      warehouse: { connect: { id: warehouse.id } },
      affectedZone: { connect: { id: zone.id } },
      ...(input.vehicleId ? { vehicle: { connect: { id: input.vehicleId } } } : {}),
      ...(input.reliefPlanId ? { reliefPlan: { connect: { id: input.reliefPlanId } } } : {}),
      distanceKm: primaryOsrm?.distanceKm ?? fallbackDistKm,
      estimatedMinutes: primaryOsrm?.estimatedMinutes ?? Math.max(10, Math.round((fallbackDistKm / 30) * 60)),
      geometryGeoJson: geometry as Prisma.InputJsonValue,
      excludedRoadIds: hazardEval.excludedRoads.map((r) => r.id) as Prisma.InputJsonValue,
      hazardWarnings: [...hazardEval.excludedRoads, ...hazardEval.warnings] as Prisma.InputJsonValue,
      isFeasible,
      isPrimary: true,
      providerSource: osrm.ok ? 'osrm+hazard-filter' : 'geodesic-fallback+hazard-filter',
    });

    return {
      route,
      excludedRoads: hazardEval.excludedRoads,
      warnings: hazardEval.warnings,
      osrmAlternatives: osrm.ok ? osrm.routes.slice(1) : [],
    };
  },
};
