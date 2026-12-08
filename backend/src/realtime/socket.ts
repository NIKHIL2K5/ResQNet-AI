import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { SocketEnvelope, SocketEventName, RoleName } from '@resqnet/shared-contracts';
import { env, allowedOrigins } from '../config/env';
import { logger } from '../config/logger';
import { AccessTokenPayload } from '../middleware/auth';
import { prisma } from '../config/prisma';

let io: SocketIOServer | null = null;

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  return Object.fromEntries(
    cookieHeader.split(';').map((part) => {
      const [key, ...rest] = part.trim().split('=');
      return [key, decodeURIComponent(rest.join('='))];
    })
  );
}

export function initializeSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use((socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token as string | undefined;
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = authToken || cookies.resqnet_access;

      if (!token) {
        return next(new Error('UNAUTHORIZED_SOCKET'));
      }

      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
      if (payload.type !== 'access') {
        return next(new Error('INVALID_TOKEN_TYPE'));
      }

      socket.data.user = {
        userId: payload.sub,
        email: payload.email,
        role: payload.role,
        fullName: payload.fullName,
      };
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED_SOCKET'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as { userId: string; role: RoleName };
    socket.join('global:ops');
    socket.join(`user:${user.userId}`);

    socket.on('subscribe:incident', async (incidentId: string, ack?: (res: { ok: boolean; error?: string }) => void) => {
      if (!incidentId || typeof incidentId !== 'string') {
        ack?.({ ok: false, error: 'Invalid incidentId' });
        return;
      }
      const incident = await prisma.incident.findUnique({ where: { id: incidentId }, select: { id: true } });
      if (!incident) {
        ack?.({ ok: false, error: 'Incident not found' });
        return;
      }
      socket.join(`incident:${incidentId}`);
      ack?.({ ok: true });
    });

    socket.on('unsubscribe:incident', (incidentId: string) => {
      if (incidentId) socket.leave(`incident:${incidentId}`);
    });

    socket.on('resync:request', async (incidentId?: string) => {
      try {
        const recentWorkflows = await prisma.agentWorkflow.findMany({
          where: incidentId ? { incidentId } : undefined,
          orderBy: { updatedAt: 'desc' },
          take: 5,
          include: { executions: { orderBy: { startedAt: 'asc' } } },
        });
        socket.emit('resync:state', {
          workflows: recentWorkflows,
          syncedAt: new Date().toISOString(),
        });
      } catch (err) {
        logger.warn({ err }, 'Socket resync failed');
      }
    });

    logger.debug({ userId: user.userId, socketId: socket.id }, 'Authenticated Socket.IO connection');
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

/**
 * Only call AFTER the underlying domain mutation has been persisted in PostgreSQL.
 */
export function emitPersistedEvent<T>(
  event: SocketEventName,
  payload: T,
  options?: { incidentId?: string; correlationId?: string; isSimulated?: boolean }
): void {
  if (!io) return;
  const envelope: SocketEnvelope<T> = {
    event,
    incidentId: options?.incidentId,
    correlationId: options?.correlationId,
    persistedAt: new Date().toISOString(),
    isSimulated: options?.isSimulated ?? false,
    payload,
  };

  io.to('global:ops').emit(event, envelope);
  if (options?.incidentId) {
    io.to(`incident:${options.incidentId}`).emit(event, envelope);
  }
}
