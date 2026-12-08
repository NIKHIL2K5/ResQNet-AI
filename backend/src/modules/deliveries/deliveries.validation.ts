import { z } from 'zod';
import { DeliveryStatus } from '@prisma/client';

export const updateDeliveryStatusSchema = z.object({
  status: z.nativeEnum(DeliveryStatus),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  etaMinutes: z.number().int().min(0).max(1440).optional(),
  notes: z.string().max(500).optional(),
  proofImageUrl: z.string().url().optional(),
  proofImagePublicId: z.string().max(255).optional(),
});
