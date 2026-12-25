import type {
  Address,
  DataSource,
  LatLng,
  Maneuver,
  Place,
  TransitSegment,
  TravelMode,
} from '@app/contracts';

import { AppError } from '../../../platform/http/errors';

export interface ComputedLeg {
  distanceMeters: number;
  travelSeconds: number;
  maneuvers?: Maneuver[];
  segments?: TransitSegment[];
}

export interface ComputedRoute {
  /** One leg between each pair of consecutive points. */
  legs: ComputedLeg[];
  path: LatLng[];
}

export interface TravelOptions {
  mode: TravelMode;
  departAt: Date;
}

/** The only source of places, coordinates, distances and travel times. */
export interface MappingProvider {
  readonly source: DataSource;
  searchPlaces(query: string, near?: LatLng): Promise<Place[]>;
  /** Resolves to undefined when the provider does not know the ID. */
  findPlace(placeId: string): Promise<Place | undefined>;
  /** The address at a point, or the closest place when the address itself is not available. */
  findAddress(location: LatLng): Promise<Address | undefined>;
  /**
   * Resolves to undefined when no route connects the points in this mode. A bus route connects
   * exactly two points, because the next departure depends on the visit in between.
   */
  computeRoute(points: LatLng[], options: TravelOptions): Promise<ComputedRoute | undefined>;
}

/** The provider could not be reached or gave an unusable reply. */
export class MappingProviderError extends AppError {
  /** `reason` is logged, so it must not contain request or reply content. */
  constructor(readonly reason: string) {
    super(503, 'PROVIDER_UNAVAILABLE', 'The map service is not responding. Try again.');
    this.name = 'MappingProviderError';
  }
}
