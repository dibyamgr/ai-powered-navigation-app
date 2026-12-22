import { z } from 'zod';

export const ErrorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'PLACE_NOT_FOUND',
  'ROUTE_NOT_FOUND',
  'PROVIDER_UNAVAILABLE',
  'INTERNAL',
]);

export const ApiErrorSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    requestId: z.string(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});

export const HealthSchema = z.object({ status: z.enum(['ok', 'unavailable']) });

export const SessionSchema = z.object({ expiresAt: z.iso.datetime() });

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
export type Health = z.infer<typeof HealthSchema>;
export type Session = z.infer<typeof SessionSchema>;
