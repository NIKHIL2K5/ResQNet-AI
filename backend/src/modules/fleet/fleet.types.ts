import { VehicleStatus } from '@prisma/client';

export interface CreateVehicleInput {
  registrationNo: string;
  name: string;
  vehicleType: string;
  maxWeightKg: number;
  maxVolumeM3: number;
  warehouseId?: string;
  assignedDriverId?: string;
  waterFordingCapable?: boolean;
  isSimulated?: boolean;
}

export interface UpdateVehicleTelemetryInput {
  latitude: number;
  longitude: number;
  status?: VehicleStatus;
}
