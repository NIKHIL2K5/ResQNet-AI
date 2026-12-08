import { NotFoundError } from '../../common/errors';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { warehousesRepository } from './warehouses.repository';
import { CreateWarehouseInput } from './warehouses.types';

export const warehousesService = {
  async list() {
    return warehousesRepository.findAll();
  },

  async getById(id: string) {
    const wh = await warehousesRepository.findById(id);
    if (!wh) throw new NotFoundError('Warehouse');
    return wh;
  },

  async create(input: CreateWarehouseInput, actor: { userId: string; role: string; correlationId?: string }) {
    const created = await warehousesRepository.create(input);
    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'WAREHOUSE_CREATED',
      resourceType: 'Warehouse',
      resourceId: created.id,
      correlationId: actor.correlationId,
      afterState: created,
    });
    return created;
  },

  async setAvailability(
    id: string,
    isAvailable: boolean,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const existing = await warehousesRepository.findById(id);
    if (!existing) throw new NotFoundError('Warehouse');
    const updated = await warehousesRepository.updateAvailability(id, isAvailable);
    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'WAREHOUSE_AVAILABILITY_UPDATED',
      resourceType: 'Warehouse',
      resourceId: id,
      correlationId: actor.correlationId,
      beforeState: { isAvailable: existing.isAvailable },
      afterState: { isAvailable: updated.isAvailable },
    });
    return updated;
  },
};
