import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { allowedOrigins, env } from './config/env';
import { logger } from './config/logger';
import { checkDatabaseHealth } from './config/prisma';
import { openApiSpec } from './config/openapi';
import { correlationMiddleware } from './middleware/correlation';
import { csrfProtection } from './middleware/auth';
import { globalRateLimiter } from './middleware/rate-limit';
import { errorHandler } from './middleware/error-handler';
import { authRoutes } from './modules/auth/auth.routes';
import { usersRoutes } from './modules/users/users.routes';
import { incidentsRoutes } from './modules/incidents/incidents.routes';
import { affectedZonesRoutes } from './modules/affected-zones/affected-zones.routes';
import { assessmentsRoutes } from './modules/assessments/assessments.routes';
import { warehousesRoutes } from './modules/warehouses/warehouses.routes';
import { inventoryRoutes } from './modules/inventory/inventory.routes';
import { suppliersRoutes } from './modules/suppliers/suppliers.routes';
import { fleetRoutes } from './modules/fleet/fleet.routes';
import { driversRoutes } from './modules/drivers/drivers.routes';
import { roadHazardsRoutes } from './modules/road-hazards/road-hazards.routes';
import { routesRoutes } from './modules/routes/routes.routes';
import { reliefPlansRoutes } from './modules/relief-plans/relief-plans.routes';
import { approvalsRoutes } from './modules/approvals/approvals.routes';
import { reliefOrdersRoutes } from './modules/relief-orders/relief-orders.routes';
import { deliveriesRoutes } from './modules/deliveries/deliveries.routes';
import { notificationsRoutes } from './modules/notifications/notifications.routes';
import { analyticsRoutes } from './modules/analytics/analytics.routes';
import { auditLogsRoutes } from './modules/audit-logs/audit-logs.routes';
import { agentsRoutes } from './modules/agents/agents.routes';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes';
import { mediaRoutes } from './modules/media/media.routes';
import { demoRoutes } from './modules/demo/demo.routes';
import { knowledgeRoutes } from './modules/knowledge/knowledge.routes';
import { ragRoutes } from './modules/rag/rag.routes';
import { aiServiceClient } from './integrations/ai-client';
import { cloudinaryService } from './config/cloudinary';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(correlationMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS policy'));
        }
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  // Knowledge-base uploads send up to 10 MB files as base64 (~13.4 MB of JSON).
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(
    pinoHttp({
      logger,
      customProps: (req) => ({ correlationId: req.correlationId }),
      autoLogging: {
        ignore: (req) => req.url === '/health' || req.url === '/ready',
      },
    })
  );
  app.use(globalRateLimiter);
  app.use(csrfProtection);

  // Health & Readiness endpoints (sanitized)
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'resqnet-backend',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/ready', async (_req, res) => {
    const dbHealth = await checkDatabaseHealth();
    const ready = dbHealth.connected;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'degraded',
      dependencies: {
        database: ready ? 'connected' : 'unavailable',
        cloudinary: cloudinaryService.isConfigured() ? 'configured' : 'unconfigured',
        aiService: env.AI_SERVICE_URL ? 'configured' : 'unconfigured',
      },
      timestamp: new Date().toISOString(),
    });
  });

  // OpenAPI Docs
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api/openapi.json', (_req, res) => res.json(openApiSpec));

  // Versioned REST API v1
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', usersRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);
  app.use('/api/v1/incidents', incidentsRoutes);
  app.use('/api/v1/assessments', assessmentsRoutes);
  app.use('/api/v1/affected-zones', affectedZonesRoutes);
  app.use('/api/v1/resources', inventoryRoutes);
  app.use('/api/v1/warehouses', warehousesRoutes);
  app.use('/api/v1/suppliers', suppliersRoutes);
  app.use('/api/v1/fleet', fleetRoutes);
  app.use('/api/v1/drivers', driversRoutes);
  app.use('/api/v1/road-hazards', roadHazardsRoutes);
  app.use('/api/v1/routes', routesRoutes);
  app.use('/api/v1/relief-plans', reliefPlansRoutes);
  app.use('/api/v1/relief-orders', reliefOrdersRoutes);
  app.use('/api/v1/deliveries', deliveriesRoutes);
  app.use('/api/v1/approvals', approvalsRoutes);
  app.use('/api/v1/agents', agentsRoutes);
  app.use('/api/v1/notifications', notificationsRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/audit-logs', auditLogsRoutes);
  app.use('/api/v1/media', mediaRoutes);
  app.use('/api/v1/knowledge', knowledgeRoutes);
  app.use('/api/v1/rag', ragRoutes);
  if (env.ENABLE_DEMO_TOOLS) {
    app.use('/api/v1/demo', demoRoutes);
  }

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'ENDPOINT_NOT_FOUND', message: 'API route not found' },
    });
  });

  app.use(errorHandler);
  return app;
}
