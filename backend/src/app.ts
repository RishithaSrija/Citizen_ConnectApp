import express from 'express';
import { createServer, Server as HttpServer } from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import path from 'path';
import swaggerUi from 'swagger-ui-express';
import swaggerJSDoc from 'swagger-jsdoc';

import { env } from './config/env';
import { corsOptions } from './config/cors';
import { connectDatabase, disconnectDatabase } from './config/database';
import { requestLogger } from './middleware/requestLogger';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import apiRoutes from './routes';
import healthRoutes from './routes/health.routes';
import { initializeSocket } from './sockets/socket';
import { logger } from './utils/logger';
import { AppError } from './utils/AppError';
import { NotificationWorker } from './services/notifications.service';

const SENSITIVE_LOG_KEY =
  /password|passwd|secret|token|credential|authorization|api[_-]?key|url|connection[_-]?string|private[_-]?key|access[_-]?key/i;
const SENSITIVE_ENV_NAME =
  /password|passwd|secret|token|credential|authorization|api[_-]?key|database[_-]?url|direct[_-]?url|private[_-]?key|access[_-]?key/i;
const URL_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`<>]+/gi;
const SENSITIVE_ASSIGNMENT =
  /(\b(?:password|passwd|secret|token|credential|authorization|api[_-]?key|url|connection[_-]?string)\b\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi;

function sanitizeStartupLogValue(value: unknown, key = '', depth = 0): unknown {
  if (depth >= 5) return '[TRUNCATED]';
  if (SENSITIVE_LOG_KEY.test(key)) return '[REDACTED]';

  if (typeof value === 'string') {
    let sanitized = value
      .replace(URL_PATTERN, '[REDACTED_URL]')
      .replace(SENSITIVE_ASSIGNMENT, '$1[REDACTED]')
      .replace(/\bBearer\s+\S+/gi, 'Bearer [REDACTED]');

    // Also remove configured secrets if Prisma includes one verbatim in its error.
    for (const [envName, secret] of Object.entries(process.env)) {
      if (secret && secret.length >= 8 && SENSITIVE_ENV_NAME.test(envName)) {
        sanitized = sanitized.split(secret).join('[REDACTED]');
      }
    }
    return sanitized;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeStartupLogValue(item, '', depth + 1));
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .slice(0, 50)
        .map(([field, item]) => [field, sanitizeStartupLogValue(item, field, depth + 1)])
    );
  }

  return value;
}

export interface AppInstance {
  app: express.Express;
  httpServer: HttpServer;
}

export function createApp(): AppInstance {
  const app = express();
  const httpServer = createServer(app);

  if (env.trustProxy) {
    app.set('trust proxy', 1);
  }

  // Initialize Socket.IO
  initializeSocket(httpServer);

  // 1. Security headers
  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );

  // 2. CORS configuration (supports comma-separated CLIENT_URL + optional regex)
  app.use(cors(corsOptions));

  // 3. Body & cookie parsers
  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: true, limit: '12mb' }));
  app.use(cookieParser());

  // 4. Request logging
  app.use(requestLogger);

  // 5. Rate limiter for API routes
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: 'Too many requests. Please try again after 15 minutes.',
      code: 'RATE_LIMITED',
    },
  });
  app.use('/api/', apiLimiter);

  // 6. Swagger UI
  const swaggerOptions = {
    definition: {
      openapi: '3.0.0',
      info: {
        title: 'CivicLink API Documentation',
        version: '1.0.0',
        description: 'AI-Powered Citizen Connect Platform REST API backend specs.',
      },
      servers: [
        {
          url: env.apiUrl,
          description: 'API server',
        },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
    apis: [path.join(__dirname, './routes/*.ts'), path.join(__dirname, './routes/*.js')],
  };

  const swaggerSpec = swaggerJSDoc(swaggerOptions);
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  // 7. Health check routes (both /health and /api/health)
  app.use('/health', healthRoutes);

  // Non-production test helper route only when NODE_ENV === 'test'
  if (env.isTest) {
    app.get('/__test/boom', () => {
      throw new Error('Simulated internal failure with sensitive secret=abc');
    });
    app.get('/__test/operational', () => {
      throw new AppError('Operational test error', 422, 'TEST_UNPROCESSABLE');
    });
    app.get('/__test/internal-app-error', () => {
      throw new AppError('Sensitive internal operation detail', 500, 'INTERNAL_DATABASE_FAILURE');
    });
  }

  // 8. Main API router
  app.use('/api', apiRoutes);

  // 9. 404 & Centralized error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, httpServer };
}

export async function startServer(): Promise<HttpServer> {
  await connectDatabase();
  NotificationWorker.start();

  const { httpServer } = createApp();

  await new Promise<void>((resolve) => {
    httpServer.listen(env.port, '0.0.0.0', () => {
      logger.info('CivicLink Backend Server Online', {
        port: env.port,
        nodeEnv: env.nodeEnv,
      });
      resolve();
    });
  });

  const shutdown = async (signal: string) => {
    logger.info('Shutdown signal received', { signal });
    NotificationWorker.stop();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  return httpServer;
}

const { app } = createApp();

if (require.main === module) {
  startServer().catch((error) => {
    const startupError = error instanceof Error
      ? error as Error & { code?: unknown; meta?: unknown }
      : null;

    logger.error('Failed to start backend server', {
      errorName: sanitizeStartupLogValue(startupError?.name ?? 'UnknownError'),
      errorMessage: sanitizeStartupLogValue(startupError?.message ?? String(error)),
      errorCode: sanitizeStartupLogValue(startupError?.code),
      errorMeta: sanitizeStartupLogValue(startupError?.meta),
    });
    process.exit(1);
  });
}

export default app;
