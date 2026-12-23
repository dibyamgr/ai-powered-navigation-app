import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

import { pino } from 'pino';
import type { DestinationStream, Logger } from 'pino';
import { pinoHttp } from 'pino-http';

/**
 * Database and provider errors can embed query parameters in their message, so only the
 * error type, code, explicit reason and stack frames are logged.
 */
export function serializeError(error: unknown) {
  if (!(error instanceof Error)) return { type: typeof error };
  const frames = error.stack?.split('\n').filter((line) => line.trimStart().startsWith('at '));
  return {
    type: error.name,
    code: 'code' in error && typeof error.code === 'string' ? error.code : undefined,
    reason: 'reason' in error && typeof error.reason === 'string' ? error.reason : undefined,
    stack: frames?.join('\n'),
  };
}

export const createLogger = (level: string, destination?: DestinationStream): Logger =>
  pino({ level, serializers: { err: serializeError } }, destination ?? pino.destination(1));

export const requestLogger = (logger: Logger) =>
  pinoHttp({
    logger,
    // Wrapping would replace errors with plain objects before they reach serializeError.
    wrapSerializers: false,
    genReqId: (_req, res) => {
      const id = randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    serializers: {
      // Query strings, headers and bodies may hold addresses, coordinates or the session cookie.
      req: (req: IncomingMessage & { id: unknown; originalUrl?: string }) => ({
        id: req.id,
        method: req.method,
        path: (req.originalUrl ?? req.url)?.split('?')[0],
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      err: serializeError,
    },
  });
