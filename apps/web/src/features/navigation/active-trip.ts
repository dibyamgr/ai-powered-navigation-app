import { z } from 'zod';

import { RouteStopSchema, TravelModeSchema } from '@app/contracts';

import type { NavigationSession } from './navigation-session';
import type { NavigationState } from './navigation-state';

const STORAGE_KEY = 'wayfinder.activeTrip';
/** Long enough for a day out, and short enough not to offer yesterday's trip. */
const MAX_AGE_MS = 12 * 60 * 60_000;

/** The rest of a trip under way. Holds no positions, and place IDs instead of names. */
const ActiveTripSchema = z.object({
  stops: z.array(RouteStopSchema).min(1),
  mode: TravelModeSchema,
  arriveBy: z.iso.datetime({ offset: true }).optional(),
  passedStops: z.number().int().nonnegative(),
});
export type ActiveTrip = z.infer<typeof ActiveTripSchema>;

const StoredTripSchema = z.object({ trip: ActiveTripSchema, savedAt: z.number() });

/** What is left to do, or nothing once the trip is over. */
export function remainingTrip(state: NavigationState | undefined): ActiveTrip | undefined {
  if (!state || state.status === 'arrived') return undefined;
  // Coming back after a visit means going on to the next stop.
  const ahead = state.status === 'visiting' ? state.stopIndex + 1 : state.stopIndex;
  return {
    stops: state.route.stops.slice(ahead).map(({ place, category, durationMinutes }) => ({
      placeId: place.placeId,
      category,
      durationMinutes,
    })),
    mode: state.route.mode,
    arriveBy: state.arriveBy,
    passedStops: state.passedStops + ahead,
  };
}

/**
 * Keeps the trip in this browser while it lasts. Phones close pages in the background to free
 * memory, for example while the screen is locked, and everything held by the page is then lost.
 */
export function keepActiveTrip(session: NavigationSession): () => void {
  let kept: string | undefined;
  return session.subscribe(() => {
    const state = session.getState();
    if (state?.isSimulated) return;
    const trip = remainingTrip(state);
    const current = JSON.stringify(trip);
    if (current === kept) return;
    kept = current;
    if (!trip) {
      forgetActiveTrip();
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ trip, savedAt: Date.now() }));
    } catch {
      // Storage can be blocked. The trip then lasts as long as the page.
    }
  });
}

export function readActiveTrip(): ActiveTrip | undefined {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    const { data } = StoredTripSchema.safeParse(stored);
    return data && Date.now() - data.savedAt < MAX_AGE_MS ? data.trip : undefined;
  } catch {
    return undefined;
  }
}

export function forgetActiveTrip(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored in the first place.
  }
}
