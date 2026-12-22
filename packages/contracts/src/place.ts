import { z } from 'zod';

import { LatLngSchema } from './geo';

/** `unknown` is explicit so that missing provider data is never presented as a satisfied need. */
export const AvailabilitySchema = z.enum(['yes', 'no', 'unknown']);

export const DataSourceSchema = z.enum(['google', 'fake']);

export const PlaceSchema = z.object({
  placeId: z.string().min(1).max(512),
  name: z.string().min(1).max(200),
  address: z.string().max(500),
  location: LatLngSchema,
  openNow: AvailabilitySchema.default('unknown'),
  accessibleParking: AvailabilitySchema.default('unknown'),
  source: DataSourceSchema,
});

export type Availability = z.infer<typeof AvailabilitySchema>;
export type DataSource = z.infer<typeof DataSourceSchema>;
export type Place = z.infer<typeof PlaceSchema>;
