import { sql } from 'drizzle-orm';
import {
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import type { TripConstraint } from '@app/contracts';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** Anonymous owner of all private data. Holds no identity attributes. */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: createdAt(),
});

const ownerId = () =>
  uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: ownerId(),
    /** Keyed hash; the raw token exists only in the browser cookie. */
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('sessions_token_hash_key').on(t.tokenHash),
    index('sessions_user_id_idx').on(t.userId),
    index('sessions_expires_at_idx').on(t.expiresAt),
  ],
);

export const tripStatus = pgEnum('trip_status', ['planned', 'active', 'completed', 'cancelled']);

export const originSource = pgEnum('origin_source', ['device', 'manual', 'place']);
export const travelMode = pgEnum('travel_mode', ['drive', 'walk', 'transit']);
export const placeSource = pgEnum('place_source', ['google', 'fake']);

/**
 * Provider terms allow place IDs to be kept, but not names, addresses, distances or routes.
 * Those are looked up again when a trip is opened.
 */
export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: ownerId(),
    status: tripStatus('status').notNull().default('planned'),
    title: text('title').notNull(),
    originSource: originSource('origin_source').notNull(),
    /** Set only for a point supplied by the user or their device. */
    originLat: doublePrecision('origin_lat'),
    originLng: doublePrecision('origin_lng'),
    originPlaceId: text('origin_place_id'),
    /** Provider that issued the place IDs of this trip. */
    placeSource: placeSource('place_source').notNull(),
    travelMode: travelMode('travel_mode').notNull().default('drive'),
    constraints: jsonb('constraints').$type<TripConstraint[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('trips_user_created_idx').on(t.userId, t.createdAt.desc()),
    check(
      'trips_origin_check',
      sql`(${t.originSource} = 'place' and ${t.originPlaceId} is not null and ${t.originLat} is null and ${t.originLng} is null)
        or (${t.originSource} <> 'place' and ${t.originPlaceId} is null and ${t.originLat} is not null and ${t.originLng} is not null)`,
    ),
  ],
);

export const stops = pgTable(
  'stops',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    /** Zero-based travel order; the highest position is the destination. */
    position: integer('position').notNull(),
    placeId: text('place_id').notNull(),
    category: text('category').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(0),
  },
  (t) => [
    uniqueIndex('stops_trip_position_key').on(t.tripId, t.position),
    check('stops_position_check', sql`${t.position} >= 0`),
    check('stops_duration_check', sql`${t.durationMinutes} >= 0`),
  ],
);

export const preferences = pgTable(
  'preferences',
  {
    userId: ownerId(),
    key: text('key').notNull(),
    value: jsonb('value').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/** Places that a visitor named, such as "Home". Holds references only, like a trip. */
export const savedPlaces = pgTable(
  'saved_places',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: ownerId(),
    label: text('label').notNull(),
    /** The label in lower case, so that "home" and "Home" are the same place. */
    labelKey: text('label_key').notNull(),
    placeId: text('place_id').notNull(),
    placeSource: placeSource('place_source').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('saved_places_user_label_key').on(t.userId, t.labelKey)],
);

/** Notes that a visitor added for the assistant to answer from. */
export const userNotes = pgTable(
  'user_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: ownerId(),
    title: text('title').notNull(),
    text: text('text').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('user_notes_user_id_idx').on(t.userId)],
);

/** Redacted orchestration metrics. Free text and coordinates must not be stored here. */
export const evaluationEvents = pgTable(
  'evaluation_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    traceId: uuid('trace_id').notNull(),
    eventType: text('event_type').notNull(),
    promptVersion: text('prompt_version'),
    model: text('model'),
    latencyMs: integer('latency_ms'),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    outcome: text('outcome').notNull(),
    metadata: jsonb('metadata').notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index('evaluation_events_trace_idx').on(t.traceId),
    index('evaluation_events_created_idx').on(t.createdAt),
  ],
);

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    userId: ownerId(),
    key: text('key').notNull(),
    /** Detects reuse of a key with a different payload. */
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status').notNull(),
    /** Refers to the trip instead of copying it, so deleting the trip removes its content. */
    responseBody: jsonb('response_body').$type<{ tripId: string }>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);
