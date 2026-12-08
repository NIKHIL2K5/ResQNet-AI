import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { disconnectPrisma, warmUpDatabase } from './config/prisma';
import { initializeSocketServer } from './realtime/socket';

const app = createApp();
const server = http.createServer(app);
initializeSocketServer(server);

server.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, nodeEnv: env.NODE_ENV, dbProvider: 'neon-postgresql' },
    'ResQNet AI Backend server listening'
  );
  void warmUpDatabase();
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Graceful shutdown initiated');
  server.close(async () => {
    await disconnectPrisma();
    logger.info('HTTP server and Neon Prisma connection closed');
    process.exit(0);
  });
  setTimeout(() => {
    logger.error('Force exiting after shutdown timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
