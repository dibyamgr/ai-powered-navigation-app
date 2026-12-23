import type { DataSource, LatLng, Maneuver, Place } from '@app/contracts';

import { AppError } from '../../../platform/http/errors';

export interface ComputedLeg {
  distanceMeters: number;
  travelSeconds: number;
  maneuvers?: Maneuver[];
}

export interface ComputedRoute {
  /** One leg between each pair of consecutive points. */
  legs: ComputedLeg[];
  path: LatLng[];
}

/** The only source of places, coordinates, distances and travel times. */
export interface MappingProvider {
  readonly source: DataSource;
  searchPlaces(query: string, near?: LatLng): Promise<Place[]>;
  /** Resolves to undefined when the provider does not know the ID. */
  findPlace(placeId: string): Promise<Place | undefined>;
  /** Resolves to undefined when no drivable route connects the points. */
  computeRoute(points: LatLng[]): Promise<ComputedRoute | undefined>;
}

/** The provider could not be reached or gave an unusable reply. */
export class MappingProviderError extends AppError {
  /** `reason` is logged, so it must not contain request or reply content. */
  constructor(readonly reason: string) {
    super(503, 'PROVIDER_UNAVAILABLE', 'The map service is not responding. Try again.');
    this.name = 'MappingProviderError';
  }
}
