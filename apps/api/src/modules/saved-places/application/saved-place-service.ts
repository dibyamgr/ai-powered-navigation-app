import { MAX_SAVED_PLACES } from '@app/contracts';
import type { SavedPlace, SavePlaceRequest } from '@app/contracts';

import { AppError } from '../../../platform/http/errors';
import type { MappingProvider } from '../../places/application/mapping-provider';
import type { PlaceReference, SavedPlaceRepository } from './saved-place-repository';

export class SavedPlaceService {
  constructor(
    private readonly repository: SavedPlaceRepository,
    private readonly maps: MappingProvider,
  ) {}

  async save(userId: string, { label, placeId }: SavePlaceRequest): Promise<SavedPlace> {
    const place = await this.maps.findPlace(placeId);
    if (!place) throw new AppError(422, 'PLACE_NOT_FOUND', 'This place is no longer available.');
    const saved = await this.references(userId);
    const isNew = !saved.some((item) => item.label.toLowerCase() === label.toLowerCase());
    if (isNew && saved.length >= MAX_SAVED_PLACES) {
      throw new AppError(
        409,
        'CONFLICT',
        `You can save ${MAX_SAVED_PLACES} places. Delete one first.`,
      );
    }
    const { source } = this.maps;
    const { id } = await this.repository.save({ userId, label, placeId, source });
    return { id, label, place };
  }

  async list(userId: string): Promise<SavedPlace[]> {
    const saved = await this.references(userId);
    return Promise.all(
      saved.map(async ({ id, label, placeId }) => ({
        id,
        label,
        place: await this.maps.findPlace(placeId),
      })),
    );
  }

  /** The labels without a request to the map provider. */
  references(userId: string): Promise<PlaceReference[]> {
    return this.repository.list(userId, this.maps.source);
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!(await this.repository.delete(userId, id))) {
      throw new AppError(404, 'NOT_FOUND', 'This place was not found.');
    }
  }
}
