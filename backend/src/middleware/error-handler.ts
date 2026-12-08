import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { AppError } from '../common/errors';
import { logger } from '../config/logger';
import { env } from '../config/env';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        correlationId: req.correlationId,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const field = firstIssue?.path?.join('.');
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: firstIssue
          ? `Request validation failed${field ? ` (${field})` : ''}: ${firstIssue.message}`
          : 'Request validation failed',
        details: err.flatten().fieldErrors,
        correlationId: req.correlationId,
      },
    });
    return;
  }

  // body-parser errors (oversized or malformed JSON bodies)
  const bodyErr = err as { type?: string; status?: number } | null;
  if (bodyErr && typeof bodyErr === 'object' && bodyErr.type === 'entity.too.large') {
    res.status(413).json({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'The uploaded file or request body is too large.',
        correlationId: req.correlationId,
      },
    });
    return;
  }
  if (bodyErr && typeof bodyErr === 'object' && bodyErr.type === 'entity.parse.failed') {
    res.status(400).json({
      success: false,
      error: {
        code: 'MALFORMED_JSON',
        message: 'Request body is not valid JSON.',
        correlationId: req.correlationId,
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_RESOURCE',
          message: 'A record with the same unique key or idempotency key already exists',
          correlationId: req.correlationId,
        },
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Target record was not found',
          correlationId: req.correlationId,
        },
      });
      return;
    }
    if (err.code === 'P2024' || err.code === 'P1001' || err.code === 'P1002') {
      res.status(503).json({
        success: false,
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database connection pool busy or waking up; please retry shortly.',
          correlationId: req.correlationId,
        },
      });
      return;
    }
  }

  logger.error(
    { err, correlationId: req.correlationId, path: req.path, method: req.method },
    'Unhandled backend error'
  );

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: env.NODE_ENV === 'production' ? 'An unexpected error occurred' : (err instanceof Error ? err.message : 'Internal error'),
      correlationId: req.correlationId,
    },
  });
}
