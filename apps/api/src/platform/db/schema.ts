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

export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: ownerId(),
    status: tripStatus('status').notNull().default('planned'),
    originLabel: text('origin_label').notNull(),
    originLat: doublePrecision('origin_lat').notNull(),
    originLng: doublePrecision('origin_lng').notNull(),
    constraints: jsonb('constraints').$type<TripConstraint[]>().notNull().default([]),
    distanceMeters: integer('distance_meters').notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('trips_user_created_idx').on(t.userId, t.createdAt.desc()),
    check('trips_distance_check', sql`${t.distanceMeters} >= 0`),
    check('trips_duration_check', sql`${t.durationSeconds} >= 0`),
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
    name: text('name').notNull(),
    address: text('address').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    category: text('category').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(0),
    source: text('source').notNull(),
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
    responseBody: jsonb('response_body').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);
