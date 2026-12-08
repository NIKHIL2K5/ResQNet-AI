import { DeliveryStatus } from '@prisma/client';

export interface UpdateDeliveryStatusInput {
  status: DeliveryStatus;
  latitude?: number;
  longitude?: number;
  etaMinutes?: number;
  notes?: string;
  proofImageUrl?: string;
  proofImagePublicId?: string;
}
