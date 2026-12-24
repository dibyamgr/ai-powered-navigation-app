import type { LatLng } from '@app/contracts';

/** What the marker shows. A bus trip changes between walking and riding. */
export type Mover = 'car' | 'bus' | 'walker';

export interface VehiclePose {
  location: LatLng;
  /** Degrees clockwise from north. */
  heading: number;
  mover: Mover;
  /** Absent while the vehicle is away from the route. */
  onPath: { path: LatLng[]; nextVertex: number } | undefined;
}

export interface CameraView {
  zoom: number;
  tilt: number;
}

/**
 * Reports the vehicle once per drawn frame while it moves. Maps apply these updates directly,
 * without going through React.
 */
export interface VehicleSource {
  /** Names the marker for screen readers. */
  readonly label: string;
  /** View from which the map follows. */
  readonly camera: CameraView;
  readonly pose: VehiclePose;
  subscribe(listener: (pose: VehiclePose) => void): () => void;
}
