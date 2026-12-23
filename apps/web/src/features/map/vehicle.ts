import type { LatLng } from '@app/contracts';

export interface VehiclePose {
  location: LatLng;
  /** Degrees clockwise from north. */
  heading: number;
  /** Absent while the vehicle is away from the route. */
  onPath: { path: LatLng[]; nextVertex: number } | undefined;
}

/**
 * Reports the vehicle once per drawn frame while it moves. Maps apply these updates directly,
 * without going through React.
 */
export interface VehicleSource {
  readonly pose: VehiclePose;
  subscribe(listener: (pose: VehiclePose) => void): () => void;
}
