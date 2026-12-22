import { createHash } from 'node:crypto';

import type { DataSource, SavedTrip, SaveTripRequest, TripSummary } from '@app/contracts';

import { AppError } from '../../../platform/http/errors';
import type { TripRepository } from './trip-repository';

const LIST_LIMIT = 100;

const tripNotFound = () => new AppError(404, 'NOT_FOUND', 'This trip was not found.');

export class TripService {
  constructor(
    private readonly repository: TripRepository,
    private readonly placeSource: DataSource,
  ) {}

  async save(
    userId: string,
    request: SaveTripRequest,
    key: string,
  ): Promise<{ trip: TripSummary; created: boolean }> {
    // Validated requests have a fixed property order, so equal requests hash equally.
    const requestHash = createHash('sha256').update(JSON.stringify(request)).digest('hex');
    const outcome = await this.repository.save(
      { ...request, userId, source: this.placeSource },
      { key, requestHash },
    );
    if (outcome.status === 'conflict') {
      throw new AppError(409, 'CONFLICT', 'This save request was already used. Try saving again.');
    }
    return { trip: outcome.trip, created: outcome.status === 'created' };
  }

  list(userId: string): Promise<TripSummary[]> {
    return this.repository.list(userId, LIST_LIMIT);
  }

  async get(userId: string, tripId: string): Promise<SavedTrip> {
    const trip = await this.repository.find(userId, tripId);
    if (!trip) throw tripNotFound();
    return trip;
  }

  async delete(userId: string, tripId: string): Promise<void> {
    if (!(await this.repository.delete(userId, tripId))) throw tripNotFound();
  }

  deleteAll(userId: string): Promise<void> {
    return this.repository.deleteAll(userId);
  }
}
