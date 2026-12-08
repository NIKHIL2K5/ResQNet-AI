import { z } from 'zod';

export const decideApprovalSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'REQUEST_MODIFICATION']),
  notes: z.string().max(1000).optional(),
  idempotencyKey: z.string().min(8).max(128).optional(),
  confirmedExecution: z.boolean().refine((v) => v === true, {
    message: 'Human confirmation is required before submitting an approval decision.',
  }),
});
