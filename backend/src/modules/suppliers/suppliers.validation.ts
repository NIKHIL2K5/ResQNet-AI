import { z } from 'zod';
import { SupplyCategory } from '@prisma/client';

export const createSupplierSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(150),
  contactName: z.string().min(2).max(120),
  contactPhone: z.string().min(5).max(40),
  contactEmail: z.string().email(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  categories: z.array(z.nativeEnum(SupplyCategory)).min(1),
  leadTimeHours: z.number().int().positive().max(240).optional().default(12),
  isSimulated: z.boolean().optional().default(false),
});
