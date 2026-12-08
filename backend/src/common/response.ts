import { Response, Request } from 'express';
import { CONTRACT_VERSION } from '@resqnet/shared-contracts';

export function sendSuccess<T>(
  req: Request,
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Record<string, unknown>
): void {
  res.status(statusCode).json({
    success: true,
    data,
    meta: {
      ...meta,
      correlationId: req.correlationId,
      timestamp: new Date().toISOString(),
      contractVersion: CONTRACT_VERSION,
    },
  });
}

export function paramId(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export function parsePagination(query: Record<string, unknown>) {
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? 25) || 25));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
