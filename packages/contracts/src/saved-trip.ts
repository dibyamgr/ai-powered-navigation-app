import { z } from 'zod';

import { DataSourceSchema } from './place';
import { RouteRequestSchema } from './route';

/** Times belong to one journey, so they are not kept with a trip that can be reused. */
const ReusableRouteSchema = RouteRequestSchema.omit({ departAt: true, arriveBy: true });

export const SaveTripRequestSchema = ReusableRouteSchema.extend({
  title: z.string().trim().min(1).max(80),
});

export const TripSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  stopCount: z.number().int().positive(),
  createdAt: z.iso.datetime(),
});

/** Holds place references only; names and routes are looked up again when a trip is opened. */
export const SavedTripSchema = TripSummarySchema.extend({
  source: DataSourceSchema,
  route: ReusableRouteSchema,
});

export const TripListSchema = z.object({ trips: z.array(TripSummarySchema) });

export type SaveTripRequest = z.infer<typeof SaveTripRequestSchema>;
export type TripSummary = z.infer<typeof TripSummarySchema>;
export type SavedTrip = z.infer<typeof SavedTripSchema>;
export type TripList = z.infer<typeof TripListSchema>;
