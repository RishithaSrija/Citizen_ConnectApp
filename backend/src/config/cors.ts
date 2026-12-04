import type { CorsOptions } from 'cors';
import { env } from './env';
import { ForbiddenError } from '../utils/AppError';

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

export function isOriginAllowed(origin?: string): boolean {
  if (!origin) {
    // Allow non-browser clients, health checks, and same-host server-to-server calls
    return true;
  }

  const normalized = normalizeOrigin(origin);
  if (env.clientUrls.includes(normalized)) {
    return true;
  }

  if (env.corsOriginRegex && env.corsOriginRegex.test(normalized)) {
    return true;
  }

  return false;
}

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(new ForbiddenError('Origin not allowed by CORS policy.', 'CORS_FORBIDDEN'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'X-Request-Id'],
};
