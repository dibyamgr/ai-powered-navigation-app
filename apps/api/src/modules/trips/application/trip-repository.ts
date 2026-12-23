import type { DataSource, SavedTrip, SaveTripRequest, TripSummary } from '@app/contracts';

export interface NewTrip extends SaveTripRequest {
  userId: string;
  source: DataSource;
}

export interface IdempotencyClaim {
  key: string;
  requestHash: string;
}

export type SaveOutcome =
  | { status: 'created' | 'repeated'; trip: TripSummary }
  /** The key was used for a different request, or for a trip that has since been deleted. */
  | { status: 'conflict' };

/** Every operation is scoped to the owner, so another user's trip looks like a missing one. */
export interface TripRepository {
  /** Saves the trip and its idempotency key together, at most once per key. */
  save(trip: NewTrip, claim: IdempotencyClaim): Promise<SaveOutcome>;
  list(userId: string, limit: number): Promise<TripSummary[]>;
  find(userId: string, tripId: string): Promise<SavedTrip | undefined>;
  delete(userId: string, tripId: string): Promise<boolean>;
  deleteAll(userId: string): Promise<void>;
}
