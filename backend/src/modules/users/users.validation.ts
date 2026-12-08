import { z } from 'zod';
import { RoleName } from '@prisma/client';

export const updateUserRoleSchema = z.object({
  role: z.nativeEnum(RoleName),
  isActive: z.boolean().optional(),
});
