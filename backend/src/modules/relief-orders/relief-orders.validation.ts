import { z } from 'zod';

export const cancelOrderSchema = z.object({
  reason: z.string().min(3).max(255),
});
