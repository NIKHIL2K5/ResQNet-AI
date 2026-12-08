import { ConflictError, NotFoundError } from '../../common/errors';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { usersRepository } from './users.repository';
import { UpdateUserRoleInput } from './users.types';

export const usersService = {
  async list(skip: number, take: number) {
    return usersRepository.findAll(skip, take);
  },

  async updateRole(
    targetUserId: string,
    input: UpdateUserRoleInput,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const existing = await usersRepository.findById(targetUserId);
    if (!existing) throw new NotFoundError('User');

    // Prevent operators from locking themselves out of administration by accident.
    if (targetUserId === actor.userId && (input.role !== existing.role.name || input.isActive === false)) {
      throw new ConflictError('You cannot change your own role or deactivate your own account.');
    }

    const updated = await usersRepository.updateRoleAndStatus(targetUserId, input.role, input.isActive);
    if (!updated) throw new NotFoundError('Role');

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'USER_ROLE_UPDATED',
      resourceType: 'User',
      resourceId: targetUserId,
      correlationId: actor.correlationId,
      beforeState: { role: existing.role.name, isActive: existing.isActive },
      afterState: { role: input.role, isActive: updated.isActive },
    });
    return updated;
  },
};
