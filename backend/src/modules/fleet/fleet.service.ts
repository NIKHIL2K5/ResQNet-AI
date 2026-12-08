import { VehicleStatus } from '@prisma/client';
import { SOCKET_EVENTS } from '@resqnet/shared-contracts';
import { NotFoundError } from '../../common/errors';
import { emitPersistedEvent } from '../../realtime/socket';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { fleetRepository } from './fleet.repository';
import { CreateVehicleInput, UpdateVehicleTelemetryInput } from './fleet.types';

const STALE_GPS_MS = 30 * 60 * 1000;

export const fleetService = {
  async list() {
    const vehicles = await fleetRepository.findAll();
    const now = Date.now();
    return vehicles.map((v) => ({
      ...v,
      gpsStatus: !v.lastGpsUpdateAt
        ? 'MISSING_GPS'
        : now - v.lastGpsUpdateAt.getTime() > STALE_GPS_MS
        ? 'STALE_GPS'
        : 'LIVE',
    }));
  },

  async create(input: CreateVehicleInput, actor: { userId: string; role: string; correlationId?: string }) {
    const created = await fleetRepository.create(input);
    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'VEHICLE_CREATED',
      resourceType: 'Vehicle',
      resourceId: created.id,
      correlationId: actor.correlationId,
      afterState: created,
    });
    return created;
  },

  async updateTelemetry(
    id: string,
    input: UpdateVehicleTelemetryInput,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const existing = await fleetRepository.findById(id);
    if (!existing) throw new NotFoundError('Vehicle');

    const updated = await fleetRepository.updateTelemetry(id, input.latitude, input.longitude, input.status);
    emitPersistedEvent(
      SOCKET_EVENTS.VEHICLE_LOCATION_UPDATED,
      {
        vehicleId: updated.id,
        registrationNo: updated.registrationNo,
        latitude: updated.currentLatitude,
        longitude: updated.currentLongitude,
        status: updated.status,
        lastGpsUpdateAt: updated.lastGpsUpdateAt,
      },
      { correlationId: actor.correlationId, isSimulated: updated.isSimulated }
    );
    return updated;
  },

  async updateStatus(
    id: string,
    status: VehicleStatus,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const existing = await fleetRepository.findById(id);
    if (!existing) throw new NotFoundError('Vehicle');
    const updated = await fleetRepository.updateStatus(id, status);
    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'VEHICLE_STATUS_UPDATED',
      resourceType: 'Vehicle',
      resourceId: id,
      correlationId: actor.correlationId,
      beforeState: { status: existing.status },
      afterState: { status: updated.status },
    });
    return updated;
  },
};
