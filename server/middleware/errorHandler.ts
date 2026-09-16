import { Request, Response, NextFunction } from 'express';
import { AppError } from '../lib/errors';
import crypto from 'crypto';

export function errorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
  }

  // Unexpected internal errors
  const traceId = crypto.randomUUID();
  console.error(`[INTERNAL_ERROR] traceId=${traceId}:`, err);

  return res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: 'An internal server error occurred',
      details: { traceId },
    },
  });
}
