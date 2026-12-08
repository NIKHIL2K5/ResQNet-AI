import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-internal-service-secret"]',
      'req.body.password',
      'req.body.passwordHash',
      'req.body.token',
      '*.password',
      '*.passwordHash',
      '*.apiKey',
      '*.apiSecret',
      '*.GEMINI_API_KEY',
      '*.GROQ_API_KEY',
      '*.CLOUDFLARE_API_TOKEN',
      '*.OPENROUTER_API_KEY',
      '*.CEREBRAS_API_KEY',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'resqnet-backend',
    env: env.NODE_ENV,
  },
});
