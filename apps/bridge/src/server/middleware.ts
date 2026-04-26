import type { Request, Response, NextFunction } from 'express';
import { v7 as uuidv7 } from 'uuid';

/**
 * Adds a unique request ID to every request for tracing.
 */
export function requestIdMiddleware(req: Request, _res: Response, next: NextFunction) {
  (req as any).requestId = uuidv7();
  next();
}

/**
 * Global error handler — returns structured JSON errors.
 */
export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  console.error('Unhandled error:', err.message);
  const status = (err as any).status || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
  });
}
