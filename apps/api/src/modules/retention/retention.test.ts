import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import * as schema from '../../platform/db/schema';
import { createLogger } from '../../platform/logging/logger';
import { createTestApi } from '../../testing/test-api';
import { RetentionService } from './application/retention-service';
import { DrizzleRetentionRepository } from './infrastructure/drizzle-retention-repository';

const api = createTestApi();
const { db } = api;
const NOW = new Date('2026-12-22T12:00:00Z');
const days = (count: number) => new Date(NOW.getTime() + count * 24 * 60 * 60_000);
let logs = '';
const service = (repository = new DrizzleRetentionRepository(db)) =>
  new RetentionService(
    repository,
    createLogger('info', { write: (line) => void (logs += line) }),
    () => NOW,
  );

beforeAll(api.migrate);
beforeEach(async () => {
  logs = '';
  await api.reset();
});
afterAll(api.close);

/** A visitor with one trip, planner event and idempotency key, all of the same age. */
async function addVisitor(sessionEnds: Date, createdAt: Date) {
  const [user] = await db.insert(schema.users).values({}).returning();
  if (!user) throw new Error('No user was created');
  const userId = user.id;
  await db
    .insert(schema.sessions)
    .values({ userId, tokenHash: crypto.randomUUID(), expiresAt: sessionEnds });
  const origin = { originSource: 'place', originPlaceId: 'fake:a', placeSource: 'fake' } as const;
  const [trip] = await db
    .insert(schema.trips)
    .values({ userId, title: 'Trip', ...origin, createdAt })
    .returning();
  if (!trip) throw new Error('No trip was created');
  await db
    .insert(schema.stops)
    .values({ tripId: trip.id, position: 0, placeId: 'fake:b', category: 'other' });
  await db.insert(schema.evaluationEvents).values({
    userId,
    traceId: crypto.randomUUID(),
    eventType: 'planner_turn',
    outcome: 'proposal',
    createdAt,
  });
  await db.insert(schema.idempotencyKeys).values({
    userId,
    key: crypto.randomUUID(),
    requestHash: 'hash',
    responseStatus: 201,
    responseBody: { tripId: trip.id },
    createdAt,
  });
}

const count = async () => ({
  users: await db.$count(schema.users),
  trips: await db.$count(schema.trips),
  stops: await db.$count(schema.stops),
  events: await db.$count(schema.evaluationEvents),
  keys: await db.$count(schema.idempotencyKeys),
});

it('removes everything of a visitor whose session has ended, and nobody else', async () => {
  await addVisitor(days(-1), days(-2));
  await addVisitor(days(10), days(0));
  await service().run();
  expect(await count()).toEqual({ users: 1, trips: 1, stops: 1, events: 1, keys: 1 });
});

it.each([
  { age: 2, left: { trips: 1, stops: 1, events: 1, keys: 0 } },
  { age: 31, left: { trips: 1, stops: 1, events: 0, keys: 0 } },
  { age: 91, left: { trips: 0, stops: 0, events: 0, keys: 0 } },
])('keeps only what is allowed after $age days for an active visitor', async ({ age, left }) => {
  await addVisitor(days(10), days(-age));
  await service().run();
  expect(await count()).toEqual({ users: 1, ...left });
});

it('reports a failure without stopping the server', async () => {
  const broken = new DrizzleRetentionRepository(db);
  broken.deleteExpired = () => Promise.reject(new Error('secret detail'));
  await expect(service(broken).run()).resolves.toBeUndefined();
  expect(logs).toContain('expired data not removed');
  expect(logs).not.toContain('secret detail');
});
