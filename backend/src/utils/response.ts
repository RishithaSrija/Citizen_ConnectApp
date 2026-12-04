import { Response } from 'express';

export function sendSuccess<T extends Record<string, unknown>>(
  res: Response,
  data: T,
  statusCode = 200
) {
  return res.status(statusCode).json({
    success: true,
    ...data,
  });
}

export function sendError(
  res: Response,
  message: string,
  statusCode = 500,
  code = 'INTERNAL_ERROR',
  details?: unknown
) {
  const payload: Record<string, unknown> = {
    success: false,
    error: message,
    code,
  };

  if (details !== undefined) {
    payload.details = details;
  }

  return res.status(statusCode).json(payload);
}
