import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { logger } from '../utils/logger';

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
  const start = process.hrtime.bigint();
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && incomingId.trim().length > 0
      ? incomingId.trim()
      : randomUUID();

  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const elapsedMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const pathOnly = req.originalUrl.split('?')[0];

    logger.info('HTTP request', {
      requestId,
      method: req.method,
      path: pathOnly,
      statusCode: res.statusCode,
      durationMs: Number(elapsedMs.toFixed(2)),
    });
  });

  next();
};
