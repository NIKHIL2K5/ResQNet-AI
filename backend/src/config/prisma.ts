import { PrismaClient } from '@prisma/client';
import { logger } from './logger';
import { env } from './env';

/**
 * Normalizes Neon PostgreSQL connection string for Prisma:
 * - Adds pgbouncer=true automatically when using Neon's `-pooler` endpoint
 *   (prevents prepared-statement & pool exhaustion errors like P2024).
 * - Sets generous connect_timeout & pool_timeout for Neon serverless cold starts.
 */
export function buildNeonDatasourceUrl(rawUrl: string): string | undefined {
  if (!rawUrl || !rawUrl.trim()) return undefined;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.includes('-pooler') && !parsed.searchParams.has('pgbouncer')) {
      parsed.searchParams.set('pgbouncer', 'true');
    }
    if (!parsed.searchParams.has('sslmode')) {
      parsed.searchParams.set('sslmode', 'require');
    }
    if (!parsed.searchParams.has('connect_timeout')) {
      parsed.searchParams.set('connect_timeout', '30');
    }
    if (!parsed.searchParams.has('pool_timeout')) {
      parsed.searchParams.set('pool_timeout', '30');
    }
    if (!parsed.searchParams.has('connection_limit')) {
      // Keep a small pool per serverless function instance; aggregate connections scale with instances.
      parsed.searchParams.set('connection_limit', '1');
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const normalizedUrl = buildNeonDatasourceUrl(env.DATABASE_URL);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(normalizedUrl ? { datasourceUrl: normalizedUrl } : {}),
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Warms the Neon serverless PostgreSQL pool at server boot with bounded retries
 * so initial user logins do not hit cold-start pool timeouts.
 */
export async function warmUpDatabase(maxAttempts = 3): Promise<void> {
  if (!env.DATABASE_URL) return;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      logger.info({ attempt, provider: 'neon-postgresql' }, 'Neon PostgreSQL connection pool warmed');
      return;
    } catch (err) {
      logger.warn({ attempt, maxAttempts, err }, 'Neon PostgreSQL warm-up attempt failed; retrying');
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 1500));
      }
    }
  }
}

export async function checkDatabaseHealth(): Promise<{ connected: boolean; provider: string; error?: string }> {
  if (!env.DATABASE_URL) {
    return { connected: false, provider: 'neon-postgresql', error: 'DATABASE_URL not configured' };
  }
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { connected: true, provider: 'neon-postgresql' };
  } catch (err) {
    logger.warn({ err }, 'Neon PostgreSQL readiness check failed');
    return {
      connected: false,
      provider: 'neon-postgresql',
      error: err instanceof Error ? err.message : 'Database connection failed',
    };
  }
}

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
