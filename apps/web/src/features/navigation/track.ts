import type { LatLng, RoutePlan } from '@app/contracts';

import { bearingBetween, between, metersBetween, toMeters } from '../../lib/geo';

/** How far a leg boundary may be moved to match the actual position of its stop. */
const STOP_SEARCH_METERS = 300;

/** A route measured along its path, so that a position can be expressed as distance travelled. */
export interface Track {
  path: LatLng[];
  /** Distance from the start to each point of the path. */
  distances: number[];
  /** Distance from the start to each stop. */
  stopsAt: number[];
}

export interface TrackPosition {
  along: number;
  /** Distance between the position and the path. */
  offset: number;
}

export function createTrack({ path, legs, stops }: RoutePlan): Track {
  const distances = [0];
  path.slice(1).forEach((point, index) => {
    const previous = path[index] ?? point;
    distances.push((distances[index] ?? 0) + metersBetween(previous, point));
  });
  const length = distances.at(-1) ?? 0;
  const track = { path, distances, stopsAt: [] as number[] };

  // The provider measures legs along the road; the simplified path is slightly shorter.
  const total = legs.reduce((sum, leg) => sum + leg.distanceMeters, 0) || 1;
  let driven = 0;
  let previous = 0;
  legs.forEach((leg, index) => {
    driven += leg.distanceMeters;
    const estimate = (driven / total) * length;
    const stop = stops[index];
    const isLast = index === legs.length - 1;
    const at =
      isLast || !stop
        ? length
        : locate(
            track,
            stop.place.location,
            Math.max(previous, estimate - STOP_SEARCH_METERS),
            Math.min(length, estimate + STOP_SEARCH_METERS),
          ).along;
    track.stopsAt.push(at);
    previous = at;
  });
  return track;
}

/**
 * Finds the closest point of the track between two distances. The limits keep a road that is
 * used twice, on the way to a stop and back, from being confused with its later use.
 */
export function locate(track: Track, point: LatLng, from: number, to: number): TrackPosition {
  let best: TrackPosition = { along: from, offset: Number.POSITIVE_INFINITY };
  for (let index = 1; index < track.path.length; index++) {
    const [start, end] = [track.path[index - 1], track.path[index]];
    const startsAt = track.distances[index - 1] ?? 0;
    const length = (track.distances[index] ?? 0) - startsAt;
    if (!start || !end || length === 0 || startsAt > to || startsAt + length < from) continue;

    const a = toMeters(start, point);
    const b = toMeters(end, point);
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const closest = (-(a.x * dx + a.y * dy) / (dx * dx + dy * dy)) * length;
    const reached = Math.min(length, to - startsAt, Math.max(0, from - startsAt, closest));
    const share = reached / length;
    const offset = Math.hypot(a.x + dx * share, a.y + dy * share);
    if (offset < best.offset) best = { along: startsAt + reached, offset };
  }
  return best;
}

/** Point and direction of travel at a distance along the track. */
export function pointAt(track: Track, along: number) {
  const found = track.distances.findIndex((distance, index) => index > 0 && distance >= along);
  const nextVertex = found === -1 ? track.path.length - 1 : found;
  const start = track.path[nextVertex - 1] ?? track.path[0] ?? { lat: 0, lng: 0 };
  const end = track.path[nextVertex] ?? start;
  const startsAt = track.distances[nextVertex - 1] ?? 0;
  const length = (track.distances[nextVertex] ?? startsAt) - startsAt || 1;
  const share = Math.min(1, Math.max(0, (along - startsAt) / length));
  return {
    point: between(start, end, share),
    bearing: bearingBetween(start, end),
    /** Index of the first path point still ahead. */
    nextVertex,
  };
}
