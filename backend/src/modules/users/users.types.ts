import { RoleName } from '@prisma/client';

export interface UpdateUserRoleInput {
  role: RoleName;
  isActive?: boolean;
}
