import { and, asc, eq } from 'drizzle-orm';

import type { DataSource } from '@app/contracts';

import type { Database } from '../../../platform/db/client';
import { savedPlaces } from '../../../platform/db/schema';
import type {
  NewSavedPlace,
  PlaceReference,
  SavedPlaceRepository,
} from '../application/saved-place-repository';

const reference = {
  id: savedPlaces.id,
  label: savedPlaces.label,
  placeId: savedPlaces.placeId,
};

export class DrizzleSavedPlaceRepository implements SavedPlaceRepository {
  constructor(private readonly db: Database) {}

  async save({ userId, label, placeId, source }: NewSavedPlace): Promise<PlaceReference> {
    const [saved] = await this.db
      .insert(savedPlaces)
      .values({ userId, label, labelKey: label.toLowerCase(), placeId, placeSource: source })
      .onConflictDoUpdate({
        target: [savedPlaces.userId, savedPlaces.labelKey],
        set: { label, placeId, placeSource: source },
      })
      .returning(reference);
    if (!saved) throw new Error('Saved place insert returned no row');
    return saved;
  }

  list(userId: string, source: DataSource): Promise<PlaceReference[]> {
    return this.db
      .select(reference)
      .from(savedPlaces)
      .where(and(eq(savedPlaces.userId, userId), eq(savedPlaces.placeSource, source)))
      .orderBy(asc(savedPlaces.createdAt));
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(savedPlaces)
      .where(and(eq(savedPlaces.id, id), eq(savedPlaces.userId, userId)))
      .returning({ id: savedPlaces.id });
    return deleted.length > 0;
  }
}
