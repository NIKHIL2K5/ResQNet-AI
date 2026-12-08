import { z } from 'zod';
import { VehicleStatus } from '@prisma/client';

export const createVehicleSchema = z.object({
  registrationNo: z.string().min(3).max(40),
  name: z.string().min(2).max(120),
  vehicleType: z.string().min(2).max(60),
  maxWeightKg: z.number().positive(),
  maxVolumeM3: z.number().positive(),
  warehouseId: z.string().uuid().optional(),
  assignedDriverId: z.string().uuid().optional(),
  waterFordingCapable: z.boolean().optional().default(false),
  isSimulated: z.boolean().optional().default(false),
});

export const updateVehicleTelemetrySchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  status: z.nativeEnum(VehicleStatus).optional(),
});

export const updateVehicleStatusSchema = z.object({
  status: z.nativeEnum(VehicleStatus),
});
