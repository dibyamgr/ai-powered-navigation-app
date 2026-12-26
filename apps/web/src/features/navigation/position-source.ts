import type { RoutePlan, TravelMode } from '@app/contracts';

import { move } from '../../lib/geo';
import type { Fix } from './navigation-state';
import { createTrack, pointAt } from './track';
import type { Track } from './track';

export type PositionFailure = 'denied' | 'unavailable';

export interface PositionObserver {
  onFix: (fix: Fix) => void;
  onFailure: (failure: PositionFailure) => void;
}

/** Reports positions until the returned function is called. */
export interface PositionSource {
  subscribe(observer: PositionObserver): () => void;
}

const PERMISSION_DENIED = 1;
const NO_POSITION_MESSAGE =
  'Your location could not be found. Check that location access is on, then try again.';

export const devicePositionSource: PositionSource = {
  subscribe({ onFix, onFailure }) {
    // Absent on insecure origins, although the DOM types declare it as always present.
    if (!('geolocation' in navigator)) {
      onFailure('denied');
      return () => undefined;
    }
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        onFix({
          location: { lat: coords.latitude, lng: coords.longitude },
          accuracyMeters: coords.accuracy,
        });
      },
      ({ code }) => {
        onFailure(code === PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, maximumAge: 1_000, timeout: 15_000 },
    );
    return () => {
      navigator.geolocation.clearWatch(watch);
    };
  },
};

/** One position, for a request that needs to know where the traveller is now. */
export const currentPosition = () =>
  new Promise<Fix>((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error(NO_POSITION_MESSAGE));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        resolve({
          location: { lat: coords.latitude, lng: coords.longitude },
          accuracyMeters: coords.accuracy,
        });
      },
      () => {
        reject(new Error(NO_POSITION_MESSAGE));
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 15_000 },
    );
  });

const TICK_MS = 500;
/** Slower ways to travel are sped up more, so that a demonstration stays short. */
const SPEED_UP: Record<TravelMode, number> = { drive: 10, walk: 40, transit: 20 };
/** Keeps consecutive positions close enough together not to pass a stop unnoticed. */
const MAX_STEP_METERS = 50;
const WRONG_TURN_STEPS = 8;
const SIMULATED_ACCURACY_METERS = 5;

/** Travels along a route faster than real time, for demonstration and testing. */
export class SimulatedDrive implements PositionSource {
  private track: Track;
  private step: number;
  private along = 0;
  private isWaiting = false;
  private detour: { bearing: number; stepsLeft: number } | undefined;
  private location;

  constructor(route: RoutePlan) {
    this.track = createTrack(route);
    this.step = stepLength(route);
    this.location = pointAt(this.track, 0).point;
  }

  follow(route: RoutePlan): void {
    this.track = createTrack(route);
    this.step = stepLength(route);
    this.along = 0;
    this.detour = undefined;
  }

  setWaiting(isWaiting: boolean): void {
    this.isWaiting = isWaiting;
  }

  takeWrongTurn(): void {
    const { bearing } = pointAt(this.track, this.along);
    this.detour = { bearing: bearing + Math.PI / 2, stepsLeft: WRONG_TURN_STEPS };
  }

  subscribe({ onFix }: PositionObserver): () => void {
    const timer = setInterval(() => {
      if (!this.isWaiting) this.advance();
      onFix({ location: this.location, accuracyMeters: SIMULATED_ACCURACY_METERS });
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }

  private advance(): void {
    if (this.detour) {
      // Waits at the end of the detour until a new route arrives.
      if (this.detour.stepsLeft === 0) return;
      this.detour.stepsLeft -= 1;
      this.location = move(this.location, this.detour.bearing, this.step);
      return;
    }
    this.along = Math.min(this.along + this.step, this.track.distances.at(-1) ?? 0);
    this.location = pointAt(this.track, this.along).point;
  }
}

const stepLength = ({ distanceMeters, travelSeconds, mode }: RoutePlan) =>
  Math.min(
    MAX_STEP_METERS,
    (distanceMeters / Math.max(1, travelSeconds)) * SPEED_UP[mode] * (TICK_MS / 1000),
  );
