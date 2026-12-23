import { ApiErrorSchema } from '@app/contracts';
import type { ErrorCode } from '@app/contracts';
import type { z } from 'zod';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
const REQUEST_TIMEOUT_MS = 12_000;

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly code: ErrorCode | 'NETWORK',
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export async function apiRequest<T extends z.ZodType>(
  path: string,
  schema: T,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<z.infer<T>> {
  let response: Response;
  let payload: unknown;
  // A recording carries its own content type.
  const isBlob = init.body instanceof Blob;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'include',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        ...(init.body !== undefined && !isBlob && { 'Content-Type': 'application/json' }),
        ...init.headers,
      },
      ...(init.body !== undefined && {
        body: init.body instanceof Blob ? init.body : JSON.stringify(init.body),
      }),
    });
    payload = response.status === 204 ? undefined : await response.json();
  } catch {
    // Covers refused connections, timeouts and non-JSON replies from an intermediate proxy.
    throw new ApiRequestError('The trip service could not be reached.', 'NETWORK');
  }

  if (!response.ok) {
    const parsed = ApiErrorSchema.safeParse(payload);
    throw parsed.success
      ? new ApiRequestError(parsed.data.error.message, parsed.data.error.code)
      : new ApiRequestError('The trip service returned an unexpected reply.', 'INTERNAL');
  }
  return schema.parse(payload);
}
