import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError, NotFoundError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { sendError } from '../utils/response';

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction) => {
  next(
    new NotFoundError(
      `Route ${req.method} ${req.originalUrl.split('?')[0]} not found.`,
      'ROUTE_NOT_FOUND'
    )
  );
};

export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) => {
  const pathOnly = req.originalUrl.split('?')[0];

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    return sendError(
      res,
      firstIssue?.message || 'Validation failed.',
      400,
      'VALIDATION_ERROR',
      err.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }))
    );
  }

  if (err instanceof SyntaxError && 'body' in err) {
    return sendError(res, 'Malformed JSON request body.', 400, 'INVALID_JSON');
  }

  if (err instanceof TokenExpiredError || err instanceof JsonWebTokenError) {
    return sendError(res, 'Invalid or expired authentication token.', 401, 'INVALID_TOKEN');
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error('Operational server error', {
        method: req.method,
        path: pathOnly,
        code: err.code,
        statusCode: err.statusCode,
      });

      if (env.isProduction) {
        return sendError(res, 'An unexpected server error occurred.', 500, 'INTERNAL_ERROR');
      }
    }
    return sendError(res, err.message, err.statusCode, err.code, err.details);
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return sendError(res, 'A record with this unique value already exists.', 409, 'DUPLICATE_RESOURCE');
    }
    if (err.code === 'P2025') {
      return sendError(res, 'Requested resource was not found.', 404, 'RESOURCE_NOT_FOUND');
    }
    logger.error('Prisma known request error', {
      method: req.method,
      path: pathOnly,
      prismaCode: err.code,
    });
    return sendError(res, 'Database operation failed.', 500, 'DATABASE_ERROR');
  }

  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientValidationError
  ) {
    logger.error('Prisma client error', {
      method: req.method,
      path: pathOnly,
      errorName: err.name,
    });
    return sendError(res, 'Database service is unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }

  // Unexpected errors: never leak stack traces, credentials, or raw messages in production
  const errorName = err instanceof Error ? err.name : 'UnknownError';
  logger.error('Unhandled server error', {
    method: req.method,
    path: pathOnly,
    errorName,
    ...(env.isProduction || !(err instanceof Error) ? {} : { message: err.message }),
  });

  const message =
    !env.isProduction && err instanceof Error && err.message
      ? err.message
      : 'An unexpected server error occurred.';

  return sendError(res, message, 500, 'INTERNAL_ERROR');
};
