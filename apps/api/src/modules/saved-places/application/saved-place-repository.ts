import type { DataSource } from '@app/contracts';

export interface PlaceReference {
  id: string;
  label: string;
  placeId: string;
}

export interface NewSavedPlace {
  userId: string;
  label: string;
  placeId: string;
  source: DataSource;
}

/** Every operation is limited to the places of one user. */
export interface SavedPlaceRepository {
  /** Replaces the place of a label that is already in use. */
  save(place: NewSavedPlace): Promise<PlaceReference>;
  /** Leaves out places of another provider, whose IDs have no meaning here. */
  list(userId: string, source: DataSource): Promise<PlaceReference[]>;
  /** Resolves to false when the user has no such place. */
  delete(userId: string, id: string): Promise<boolean>;
}
