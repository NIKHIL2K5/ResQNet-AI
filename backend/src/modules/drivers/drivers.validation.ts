import { z } from 'zod';
import { DriverStatus } from '@prisma/client';

export const createDriverSchema = z.object({
  employeeCode: z.string().min(2).max(40),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(5).max(40),
  licenseNumber: z.string().min(4).max(60),
  status: z.nativeEnum(DriverStatus).optional().default(DriverStatus.AVAILABLE),
});
