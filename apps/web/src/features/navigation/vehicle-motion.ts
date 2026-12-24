import type { LatLng, RoutePlan } from '@app/contracts';

import { bearingBetween, between, metersBetween, turnBetween } from '../../lib/geo';
import type { VehiclePose, VehicleSource } from '../map/vehicle';
import type { NavigationState } from './navigation-state';
import { createTrack, moverAt, pointAt } from './track';
import type { Track } from './track';

/** Limits for the time taken to reach a new position, normally the time since the last one. */
const MIN_GLIDE_MS = 200;
const MAX_GLIDE_MS = 1_500;
/** Longer gaps are a lost signal, not a movement worth animating. */
const MAX_GLIDE_METERS = 300;
/** Time constant for turning; larger values turn more gently. */
const TURN_MS = 350;
const SETTLED_DEGREES = 0.5;
/** Shorter movements are GPS noise and say nothing about direction. */
const MIN_BEARING_METERS = 3;

const toDegrees = (bearing: number) => (bearing * 180) / Math.PI;

interface Glide {
  from: { location: LatLng; along: number | undefined };
  to: { location: LatLng; track: Track | undefined; along: number };
  startedAt: number;
  duration: number;
}

/**
 * Turns occasional positions into continuous movement. The vehicle glides between two received
 * positions and never ahead of the latest one. It follows the bends of the road while on route.
 */
export class VehicleMotion implements VehicleSource {
  readonly label = 'Your position';
  readonly camera = { zoom: 17, tilt: 45 };
  pose: VehiclePose = {
    location: { lat: 0, lng: 0 },
    heading: 0,
    mover: 'car',
    onPath: undefined,
  };
  private readonly listeners = new Set<(pose: VehiclePose) => void>();
  private track: Track | undefined;
  private along = 0;
  private targetHeading = 0;
  private glide: Glide | undefined;
  private frame: number | undefined;
  private drawnAt = 0;
  private receivedAt = 0;

  constructor(private readonly isMotionReduced: () => boolean) {}

  subscribe(listener: (pose: VehiclePose) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  reset(route: RoutePlan): void {
    this.stop();
    const track = createTrack(route);
    const { point, bearing } = pointAt(track, 0);
    this.track = undefined;
    this.targetHeading = toDegrees(bearing);
    this.receivedAt = performance.now();
    this.publish({
      location: point,
      heading: this.targetHeading,
      mover: moverAt(track, 0),
      onPath: undefined,
    });
  }

  follow({ status, fix, track, progress, offRouteFixes }: NavigationState): void {
    if (!fix) return;
    const isOnRoute = status === 'driving' && offRouteFixes === 0;
    const location = isOnRoute ? pointAt(track, progress).point : fix.location;
    const now = performance.now();
    const distance = metersBetween(this.pose.location, location);
    const isInstant = this.isMotionReduced() || distance > MAX_GLIDE_METERS;

    this.glide = {
      from: {
        location: this.pose.location,
        along: isOnRoute && this.track === track ? this.along : undefined,
      },
      to: { location, track: isOnRoute ? track : undefined, along: progress },
      startedAt: now,
      duration: isInstant
        ? 0
        : Math.min(MAX_GLIDE_MS, Math.max(MIN_GLIDE_MS, now - this.receivedAt)),
    };
    if (distance > MIN_BEARING_METERS) {
      this.targetHeading = toDegrees(bearingBetween(this.pose.location, location));
    }
    this.receivedAt = now;
    if (this.frame !== undefined) return;
    this.drawnAt = now;
    this.frame = requestAnimationFrame(this.draw);
  }

  stop(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.glide = undefined;
  }

  private readonly draw = (): void => {
    this.frame = undefined;
    const { glide } = this;
    if (!glide) return;
    const now = performance.now();
    const share = glide.duration === 0 ? 1 : Math.min(1, (now - glide.startedAt) / glide.duration);
    const { location, mover, onPath } = this.placeAt(glide, share);

    const turn = turnBetween(this.pose.heading, this.targetHeading);
    const turned =
      glide.duration === 0 ? turn : turn * (1 - Math.exp(-(now - this.drawnAt) / TURN_MS));
    this.drawnAt = now;
    this.publish({ location, mover, onPath, heading: this.pose.heading + turned });

    // Drawing pauses while the vehicle stands still.
    if (share < 1 || Math.abs(turn - turned) > SETTLED_DEGREES) {
      this.frame = requestAnimationFrame(this.draw);
    }
  };

  private placeAt({ from, to }: Glide, share: number): Omit<VehiclePose, 'heading'> {
    const { track } = to;
    this.track = track;
    if (!track) {
      return {
        location: between(from.location, to.location, share),
        mover: this.pose.mover,
        onPath: undefined,
      };
    }

    this.along = from.along === undefined ? to.along : from.along + (to.along - from.along) * share;
    const { point, bearing, nextVertex } = pointAt(track, this.along);
    this.targetHeading = toDegrees(bearing);
    return {
      // Joining a route starts from wherever the vehicle was drawn, not from the route itself.
      location: from.along === undefined ? between(from.location, to.location, share) : point,
      mover: moverAt(track, this.along),
      onPath: { path: track.path, nextVertex },
    };
  }

  private publish(pose: VehiclePose): void {
    this.pose = pose;
    for (const listener of this.listeners) listener(pose);
  }
}
