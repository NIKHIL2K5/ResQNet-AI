import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '.env' });
dotenv.config({ path: '../.env' });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  ENABLE_DEMO_TOOLS: z.enum(['true', 'false']).default('true').transform((value) => value === 'true'),
  ENABLE_PUBLIC_REGISTRATION: z.preprocess(
    (value) => value === undefined ? (process.env.NODE_ENV === 'production' ? 'false' : 'true') : value,
    z.enum(['true', 'false'])
  ).transform((value) => value === 'true'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  COOKIE_SECRET: z.string().min(16).default('dev-cookie-secret-change-in-production-32'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-in-production-32'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-production-32'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),
  INTERNAL_SERVICE_SECRET: z.string().min(16).default('dev-internal-service-secret-change-prod'),

  // Neon Cloud PostgreSQL
  DATABASE_URL: z.string().optional().default(''),
  DIRECT_URL: z.string().optional().default(''),

  // Cloudinary Cloud Image Storage (no local image storage)
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_UPLOAD_FOLDER: z.string().default('resqnet-ai'),

  // AI Service
  AI_SERVICE_URL: z.string().default('http://localhost:8000'),
  AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

  // External Services
  OPEN_METEO_BASE_URL: z.string().default('https://api.open-meteo.com/v1'),
  OSRM_BASE_URL: z.string().default('https://router.project-osrm.org'),
  NOMINATIM_BASE_URL: z.string().default('https://nominatim.openstreetmap.org'),
  NOMINATIM_USER_AGENT: z.string().default('ResQNet-AI-Demonstrator/1.0'),
}).superRefine((config, ctx) => {
  if (config.NODE_ENV !== 'production') return;

  if (config.ENABLE_DEMO_TOOLS) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ENABLE_DEMO_TOOLS'], message: 'must be false in production' });
  }

  const requiredSecrets: Array<[string, string]> = [
    ['COOKIE_SECRET', config.COOKIE_SECRET],
    ['JWT_ACCESS_SECRET', config.JWT_ACCESS_SECRET],
    ['JWT_REFRESH_SECRET', config.JWT_REFRESH_SECRET],
    ['INTERNAL_SERVICE_SECRET', config.INTERNAL_SERVICE_SECRET],
  ];
  const developmentDefaults = new Set([
    'dev-cookie-secret-change-in-production-32',
    'dev-access-secret-change-in-production-32',
    'dev-refresh-secret-change-in-production-32',
    'dev-internal-service-secret-change-prod',
  ]);

  for (const [key, value] of requiredSecrets) {
    if (value.length < 32 || developmentDefaults.has(value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: 'must be a unique secret of at least 32 characters in production' });
    }
  }
  if (new Set(requiredSecrets.map(([, value]) => value)).size !== requiredSecrets.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['JWT_ACCESS_SECRET'], message: 'production secrets must be different values' });
  }

  if (!/^postgres(?:ql)?:\/\//i.test(config.DATABASE_URL)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['DATABASE_URL'], message: 'must be a PostgreSQL connection URL in production' });
  }
  if (!/^postgres(?:ql)?:\/\//i.test(config.DIRECT_URL)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['DIRECT_URL'], message: 'must be a direct PostgreSQL URL for migrations in production' });
  }
  if (!config.AI_SERVICE_URL.trim() || /localhost|127\.0\.0\.1/i.test(config.AI_SERVICE_URL)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['AI_SERVICE_URL'], message: 'must point to the deployed AI service in production' });
  }

  const origins = config.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);
  if (origins.length === 0 || origins.some((origin) => {
    try {
      const url = new URL(origin);
      return url.protocol !== 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.origin !== origin;
    } catch {
      return true;
    }
  })) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['CORS_ORIGIN'], message: 'must contain exact HTTPS frontend origins in production' });
  }
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const allowedOrigins = env.CORS_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);
