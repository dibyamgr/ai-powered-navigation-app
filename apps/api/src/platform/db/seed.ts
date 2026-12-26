import { desc } from 'drizzle-orm';

import type { RouteStop } from '@app/contracts';

import { TripService } from '../../modules/trips/application/trip-service';
import { DrizzleTripRepository } from '../../modules/trips/infrastructure/drizzle-trip-repository';
import { createDatabase } from './client';
import { sessions } from './schema';

/** Adds sample trips to the most recent visitor, because trips always belong to a session. */
const stop = (id: string, category: RouteStop['category'], durationMinutes = 0): RouteStop => ({
  placeId: `fake:${id}`,
  category,
  durationMinutes,
});
const origin = { source: 'manual' as const, location: { lat: 47.5615, lng: -52.7126 } };
const SAMPLE_TRIPS = [
  {
    title: 'Sample: clinic with errands',
    origin,
    stops: [
      stop('harbour-fuel', 'fuel', 5),
      stop('lantern-pharmacy', 'pharmacy', 10),
      stop('north-clinic', 'other'),
    ],
  },
  {
    title: 'Sample: coffee and museum',
    origin,
    stops: [stop('driftwood-coffee', 'coffee', 20), stop('breakwater-museum', 'other')],
  },
];

const { DATABASE_URL, NODE_ENV } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is required');
if (NODE_ENV === 'production') throw new Error('Sample data must not be added in production');

const { db, close } = createDatabase(DATABASE_URL, (error) => {
  process.stderr.write(`Database connection failed: ${error.message}\n`);
});
try {
  const [visitor] = await db
    .select({ userId: sessions.userId })
    .from(sessions)
    .orderBy(desc(sessions.createdAt))
    .limit(1);
  if (visitor) {
    const service = new TripService(new DrizzleTripRepository(db), 'fake');
    for (const trip of SAMPLE_TRIPS) {
      await service.save(visitor.userId, { ...trip, mode: 'drive' }, crypto.randomUUID());
    }
    process.stdout.write(`Added ${SAMPLE_TRIPS.length} sample trips to the most recent visitor\n`);
  } else {
    process.stdout.write('No visitor yet: open the web app once, then run this command again\n');
  }
} finally {
  await close();
}
