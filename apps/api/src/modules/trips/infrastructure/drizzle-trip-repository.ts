import { and, asc, count, desc, eq } from 'drizzle-orm';

import { RouteOriginSchema, StopCategorySchema } from '@app/contracts';
import type { RouteOrigin, SavedTrip, TripSummary } from '@app/contracts';

import type { Database } from '../../../platform/db/client';
import { idempotencyKeys, stops, trips } from '../../../platform/db/schema';
import type {
  IdempotencyClaim,
  NewTrip,
  SaveOutcome,
  TripRepository,
} from '../application/trip-repository';

const summaryColumns = {
  id: trips.id,
  title: trips.title,
  createdAt: trips.createdAt,
  stopCount: count(stops.id),
};

const toSummary = (row: Omit<TripSummary, 'createdAt'> & { createdAt: Date }): TripSummary => ({
  id: row.id,
  title: row.title,
  stopCount: row.stopCount,
  createdAt: row.createdAt.toISOString(),
});

export class DrizzleTripRepository implements TripRepository {
  constructor(private readonly db: Database) {}

  save(trip: NewTrip, claim: IdempotencyClaim): Promise<SaveOutcome> {
    return this.db.transaction(async (tx) => {
      const tripId = crypto.randomUUID();
      // A concurrent request with the same key waits here until the first one commits.
      const claimed = await tx
        .insert(idempotencyKeys)
        .values({ userId: trip.userId, ...claim, responseStatus: 201, responseBody: { tripId } })
        .onConflictDoNothing()
        .returning({ key: idempotencyKeys.key });
      if (claimed.length === 0) return findRepeated(tx, trip.userId, claim);

      const [saved] = await tx
        .insert(trips)
        .values({
          id: tripId,
          userId: trip.userId,
          title: trip.title,
          placeSource: trip.source,
          travelMode: trip.mode,
          ...originColumns(trip.origin),
        })
        .returning({ id: trips.id, title: trips.title, createdAt: trips.createdAt });
      if (!saved) throw new Error('Trip insert returned no row');
      await tx
        .insert(stops)
        .values(trip.stops.map((stop, position) => ({ ...stop, tripId, position })));
      return { status: 'created', trip: toSummary({ ...saved, stopCount: trip.stops.length }) };
    });
  }

  async list(userId: string, limit: number): Promise<TripSummary[]> {
    const rows = await this.db
      .select(summaryColumns)
      .from(trips)
      .innerJoin(stops, eq(stops.tripId, trips.id))
      .where(eq(trips.userId, userId))
      .groupBy(trips.id)
      .orderBy(desc(trips.createdAt))
      .limit(limit);
    return rows.map(toSummary);
  }

  async find(userId: string, tripId: string): Promise<SavedTrip | undefined> {
    const [trip] = await this.db
      .select()
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)));
    if (!trip) return undefined;
    const rows = await this.db
      .select()
      .from(stops)
      .where(eq(stops.tripId, tripId))
      .orderBy(asc(stops.position));
    return {
      ...toSummary({ ...trip, stopCount: rows.length }),
      source: trip.placeSource,
      route: {
        origin: toOrigin(trip),
        mode: trip.travelMode,
        stops: rows.map(({ placeId, category, durationMinutes }) => ({
          placeId,
          category: StopCategorySchema.parse(category),
          durationMinutes,
        })),
      },
    };
  }

  async delete(userId: string, tripId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
      .returning({ id: trips.id });
    return deleted.length > 0;
  }

  async deleteAll(userId: string): Promise<void> {
    await this.db.delete(trips).where(eq(trips.userId, userId));
  }
}

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

async function findRepeated(
  tx: Transaction,
  userId: string,
  { key, requestHash }: IdempotencyClaim,
): Promise<SaveOutcome> {
  const [previous] = await tx
    .select()
    .from(idempotencyKeys)
    .where(and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, key)));
  if (previous?.requestHash !== requestHash) return { status: 'conflict' };

  const [trip] = await tx
    .select(summaryColumns)
    .from(trips)
    .innerJoin(stops, eq(stops.tripId, trips.id))
    .where(and(eq(trips.id, previous.responseBody.tripId), eq(trips.userId, userId)))
    .groupBy(trips.id);
  return trip ? { status: 'repeated', trip: toSummary(trip) } : { status: 'conflict' };
}

const originColumns = (origin: RouteOrigin) =>
  origin.source === 'place'
    ? { originSource: origin.source, originPlaceId: origin.placeId }
    : {
        originSource: origin.source,
        originLat: origin.location.lat,
        originLng: origin.location.lng,
      };

const toOrigin = (trip: typeof trips.$inferSelect): RouteOrigin =>
  RouteOriginSchema.parse({
    source: trip.originSource,
    placeId: trip.originPlaceId,
    location: { lat: trip.originLat, lng: trip.originLng },
  });
