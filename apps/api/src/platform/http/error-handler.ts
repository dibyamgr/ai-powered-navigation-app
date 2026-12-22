import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

import type { ApiError } from '@app/contracts';

import { AppError } from './errors';

export const notFoundHandler: RequestHandler = () => {
  throw new AppError(404, 'NOT_FOUND', 'The requested resource was not found.');
};

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const { status, body } = toResponse(error, res.get('X-Request-Id') ?? '');
  if (status >= 500) {
    req.log.error({ err: error }, 'request failed');
  }
  res.status(status).json(body);
};

function toResponse(error: unknown, requestId: string): { status: number; body: ApiError } {
  if (error instanceof AppError) {
    return {
      status: error.status,
      body: { error: { code: error.code, message: error.message, requestId } },
    };
  }
  if (error instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Some of the submitted information is not valid.',
          requestId,
          details: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      },
    };
  }
  const clientStatus = bodyParserStatus(error);
  if (clientStatus) {
    return {
      status: clientStatus,
      body: {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'The request body could not be read.',
          requestId,
        },
      },
    };
  }
  return {
    status: 500,
    body: {
      error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.', requestId },
    },
  };
}

/** Body-parser errors carry a 4xx status, for example for malformed or oversized JSON. */
function bodyParserStatus(error: unknown): number | undefined {
  if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
    return error.status >= 400 && error.status < 500 ? error.status : undefined;
  }
  return undefined;
}
