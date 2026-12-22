import cors from 'cors';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';

import { AppError } from './errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const corsPolicy = (origins: string[]): RequestHandler =>
  cors({ origin: origins, credentials: true });

/**
 * CORS stops a foreign page from reading a response but not from sending the request,
 * so writes from unlisted origins are rejected before they take effect.
 */
export function rejectForeignWrites(origins: string[]): RequestHandler {
  const allowed = new Set(origins);
  return (req, _res, next) => {
    const origin = req.get('origin');
    if (!SAFE_METHODS.has(req.method) && origin && !allowed.has(origin)) {
      throw new AppError(403, 'FORBIDDEN', 'Requests from this origin are not allowed.');
    }
    next();
  };
}

/** Counts are held per process; a shared store is needed when running several instances. */
export const requestLimit = (limit: number, windowMs = 60_000): RequestHandler =>
  rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment.'));
    },
  });
