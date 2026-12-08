import { DriverStatus } from '@prisma/client';

export interface CreateDriverInput {
  employeeCode: string;
  fullName: string;
  phone: string;
  licenseNumber: string;
  status?: DriverStatus;
}
