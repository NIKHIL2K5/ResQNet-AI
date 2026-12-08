import { z } from 'zod';

export const createWarehouseSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(150),
  address: z.string().min(4).max(300),
  city: z.string().min(2).max(80),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  capacityKg: z.number().positive(),
  isAvailable: z.boolean().optional().default(true),
  imageUrl: z.string().url().optional(),
  imagePublicId: z.string().max(255).optional(),
  isSimulated: z.boolean().optional().default(false),
});

export const toggleWarehouseAvailabilitySchema = z.object({
  isAvailable: z.boolean(),
});
