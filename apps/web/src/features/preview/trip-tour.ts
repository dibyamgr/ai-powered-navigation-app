import type { LatLng, RoutePlan } from '@app/contracts';

import { bearingBetween, turnBetween } from '../../lib/geo';
import type { CameraView, VehiclePose, VehicleSource } from '../map/vehicle';
import { createTrack, moverAt, pointAt } from '../navigation/track';
import type { Track } from '../navigation/track';

const MIN_SECONDS = 12;
const MAX_SECONDS = 30;
const SECONDS_PER_STOP = 8;
/** Speed across the screen that keeps streets readable. */
const PIXELS_PER_SECOND = 140;
const EQUATOR_METERS_PER_PIXEL = 156_543.034;
const ZOOM_LIMITS = { min: 10, max: 16 };
/** Looking ahead smooths small bends out of the camera's direction. */
const LOOK_AHEAD_SECONDS = 1;
const TURN_MS = 700;

/** Flies along a planned route. It shows the plan only and says nothing about the real position. */
export class TripTour implements VehicleSource {
  readonly label = 'Preview position';
  readonly camera: CameraView;
  readonly seconds: number;
  elapsed = 0;
  isPlaying = false;
  pose: VehiclePose;
  private readonly track: Track;
  private readonly length: number;
  private readonly listeners = new Set<(pose: VehiclePose) => void>();
  private frame: number | undefined;
  private drawnAt = 0;

  constructor(readonly route: RoutePlan) {
    this.track = createTrack(route);
    this.length = this.track.distances.at(-1) ?? 0;
    this.seconds = Math.min(
      MAX_SECONDS,
      Math.max(MIN_SECONDS, route.stops.length * SECONDS_PER_STOP),
    );
    this.camera = {
      zoom: zoomFor(this.length / this.seconds, route.origin.location),
      tilt: 60,
    };
    this.pose = this.poseAt(0, this.headingAt(0));
  }

  /** Index of the stop being approached. */
  get stopIndex(): number {
    const next = this.track.stopsAt.findIndex((at) => at >= this.along);
    return next === -1 ? this.route.stops.length - 1 : next;
  }

  subscribe = (listener: (pose: VehiclePose) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  play(): void {
    if (this.isPlaying) return;
    if (this.elapsed >= this.seconds) this.seek(0);
    this.isPlaying = true;
    this.drawnAt = performance.now();
    this.frame = requestAnimationFrame(this.draw);
    this.publish(this.pose);
  }

  pause(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this.publish(this.pose);
  }

  seek(seconds: number): void {
    this.elapsed = Math.min(this.seconds, Math.max(0, seconds));
    this.publish(this.poseAt(this.along, this.headingAt(this.along)));
  }

  private readonly draw = (): void => {
    const now = performance.now();
    const passed = now - this.drawnAt;
    this.drawnAt = now;
    this.elapsed = Math.min(this.seconds, this.elapsed + passed / 1000);
    const { heading } = this.pose;
    const turn = turnBetween(heading, this.headingAt(this.along));
    const next = this.poseAt(this.along, heading + turn * (1 - Math.exp(-passed / TURN_MS)));

    this.isPlaying = this.elapsed < this.seconds;
    this.frame = this.isPlaying ? requestAnimationFrame(this.draw) : undefined;
    this.publish(next);
  };

  private get along(): number {
    return (this.elapsed / this.seconds) * this.length;
  }

  private headingAt(along: number): number {
    const ahead = (this.length / this.seconds) * LOOK_AHEAD_SECONDS;
    // Near the end the last stretch is used, because nothing lies ahead of the destination.
    const from = Math.min(along, Math.max(0, this.length - ahead));
    const bearing = bearingBetween(
      pointAt(this.track, from).point,
      pointAt(this.track, from + ahead).point,
    );
    return (bearing * 180) / Math.PI;
  }

  private poseAt(along: number, heading: number): VehiclePose {
    const { point, nextVertex } = pointAt(this.track, along);
    return {
      location: point,
      heading,
      mover: moverAt(this.track, along),
      onPath: { path: this.track.path, nextVertex },
    };
  }

  private publish(pose: VehiclePose): void {
    this.pose = pose;
    for (const listener of this.listeners) listener(pose);
  }
}

function zoomFor(metersPerSecond: number, { lat }: LatLng): number {
  const metersPerPixel = Math.max(metersPerSecond, 1) / PIXELS_PER_SECOND;
  const zoom = Math.log2(
    (EQUATOR_METERS_PER_PIXEL * Math.cos((lat * Math.PI) / 180)) / metersPerPixel,
  );
  return Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, zoom));
}
