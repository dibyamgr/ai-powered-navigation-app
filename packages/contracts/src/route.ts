import { z } from 'zod';

import { LatLngSchema } from './geo';
import { DataSourceSchema, PlaceSchema } from './place';
import { MAX_STOPS, PlannedStopSchema } from './trip-plan';

export const PlaceSearchRequestSchema = z.object({
  query: z.string().trim().min(2).max(200),
  /** Ranks nearby matches first without excluding distant ones. */
  near: LatLngSchema.optional(),
});

export const PlaceSearchResultSchema = z.object({ places: z.array(PlaceSchema) });

const placeId = PlaceSchema.shape.placeId;

export const TravelModeSchema = z.enum(['drive', 'walk', 'transit']);

/** Reads one place again, for example after it was tapped on the map. */
export const PlaceLookupRequestSchema = z.object({ placeId });

export const AddressRequestSchema = z.object({ location: LatLngSchema });

export const AddressSchema = z.object({
  place: PlaceSchema,
  /** False when the exact address is not known and this is only the closest place. */
  isExact: z.boolean(),
});

/** Places are referenced by ID so that the server, not the client, supplies their coordinates. */
export const RouteOriginSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('device'), location: LatLngSchema }),
  z.object({ source: z.literal('manual'), location: LatLngSchema }),
  z.object({ source: z.literal('place'), placeId }),
]);

export const RouteStopSchema = z.object({
  placeId,
  category: PlannedStopSchema.shape.category,
  durationMinutes: PlannedStopSchema.shape.durationMinutes,
});

/** Stops are in travel order and the last one is the destination. */
export const RouteRequestSchema = z.object({
  origin: RouteOriginSchema,
  stops: z
    .array(RouteStopSchema)
    .min(1)
    .max(MAX_STOPS + 1),
  /** When to set off. A time that has passed counts as now. */
  departAt: z.iso.datetime({ offset: true }).optional(),
  /** Latest arrival at the destination. Without `departAt`, the server works out when to leave. */
  arriveBy: z.iso.datetime({ offset: true }).optional(),
  mode: TravelModeSchema.default('drive'),
});

export const ManeuverSchema = z.object({
  direction: z.enum([
    'left',
    'right',
    'slightLeft',
    'slightRight',
    'uTurn',
    'roundabout',
    'merge',
    'straight',
  ]),
  /** Wording of the map provider, unchanged. */
  text: z.string().min(1).max(300),
  /** Where the manoeuvre happens, measured from the start of its leg. */
  metersIntoLeg: z.number().int().nonnegative(),
});

const seconds = z.number().int().nonnegative();
const distanceMeters = z.number().int().nonnegative();

/** Part of a leg by bus. */
export const TransitSegmentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('walk'), seconds, distanceMeters }),
  z.object({ kind: z.literal('wait'), seconds }),
  z.object({
    kind: z.literal('ride'),
    seconds,
    distanceMeters,
    /** Number or name shown on the bus. */
    line: z.string(),
    towards: z.string(),
    from: z.string(),
    to: z.string(),
    departAt: z.iso.datetime(),
    arriveAt: z.iso.datetime(),
  }),
]);

export const RouteLegSchema = z.object({
  distanceMeters: z.number().int().nonnegative(),
  travelSeconds: z.number().int().nonnegative(),
  arriveAt: z.iso.datetime(),
  /** In travel order. Absent when the provider gives no directions. */
  maneuvers: z.array(ManeuverSchema).optional(),
  /** Covers the whole leg in travel order. Present only when travelling by bus. */
  segments: z.array(TransitSegmentSchema).optional(),
});

const slackSeconds = z.number().int();

export const DeadlineCheckSchema = z.object({
  at: z.iso.datetime({ offset: true }),
  /** Time left on arrival; negative when late. */
  slackSeconds,
  /** Set for a late trip that could still arrive on time by leaving before the chosen time. */
  leaveBy: z.iso.datetime().optional(),
  /** Calculated routes that arrive sooner. Empty when the trip is on time. */
  alternatives: z.array(
    z.object({
      /** Positions in `stops` that this route leaves out. */
      removeStops: z.array(z.number().int().nonnegative()).min(1),
      arriveAt: z.iso.datetime(),
      slackSeconds,
    }),
  ),
});

export const RoutePlanSchema = z.object({
  source: DataSourceSchema,
  mode: TravelModeSchema,
  origin: z.object({ location: LatLngSchema, place: PlaceSchema.optional() }),
  stops: z.array(RouteStopSchema.omit({ placeId: true }).extend({ place: PlaceSchema })),
  /** `legs[i]` ends at `stops[i]`. */
  legs: z.array(RouteLegSchema),
  path: z.array(LatLngSchema),
  departAt: z.iso.datetime(),
  /** Whether the traveller leaves right away, chose the time, or follows the deadline. */
  departure: z.enum(['now', 'chosen', 'calculated']),
  distanceMeters: z.number().int().nonnegative(),
  travelSeconds: z.number().int().nonnegative(),
  /** Travel plus visits, up to arrival at the destination. */
  totalSeconds: z.number().int().nonnegative(),
  /** Present when the request had an arrival deadline. */
  deadline: DeadlineCheckSchema.optional(),
});

export type TravelMode = z.infer<typeof TravelModeSchema>;
export type TransitSegment = z.infer<typeof TransitSegmentSchema>;
export type PlaceLookupRequest = z.infer<typeof PlaceLookupRequestSchema>;
export type AddressRequest = z.infer<typeof AddressRequestSchema>;
export type Address = z.infer<typeof AddressSchema>;
export type PlaceSearchRequest = z.infer<typeof PlaceSearchRequestSchema>;
export type PlaceSearchResult = z.infer<typeof PlaceSearchResultSchema>;
export type RouteOrigin = z.infer<typeof RouteOriginSchema>;
export type RouteStop = z.infer<typeof RouteStopSchema>;
export type RouteRequest = z.infer<typeof RouteRequestSchema>;
export type Maneuver = z.infer<typeof ManeuverSchema>;
export type RouteLeg = z.infer<typeof RouteLegSchema>;
export type DeadlineCheck = z.infer<typeof DeadlineCheckSchema>;
export type RoutePlan = z.infer<typeof RoutePlanSchema>;
