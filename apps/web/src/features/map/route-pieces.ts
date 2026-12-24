import type { LatLng, RoutePlan } from '@app/contracts';

import { bearingBetween, move } from '../../lib/geo';
import { createTrack, pointAt } from '../navigation/track';
import type { Track } from '../navigation/track';
import { legColor } from '../trip/leg-colors';

/** Stretch of the route path drawn in one style. */
export interface RoutePiece {
  leg: number;
  color: string;
  isWalked: boolean;
  /** First and last index in the path. Neighbouring pieces share a point. */
  from: number;
  to: number;
}

/** Splits a route at its stops and wherever a bus trip changes between walking and riding. */
export function routePieces(route: RoutePlan): RoutePiece[] {
  const track = createTrack(route);
  const pieces: RoutePiece[] = [];
  let from = 0;
  const add = (leg: number, isWalked: boolean, until: number) => {
    const to = Math.max(from, nearestVertex(track, until));
    if (to > from) pieces.push({ leg, color: legColor(leg), isWalked, from, to });
    from = to;
  };
  route.legs.forEach((_leg, leg) => {
    const end = track.stopsAt[leg] ?? 0;
    for (const { until, mover } of track.stretches.filter((stretch) => stretch.leg === leg)) {
      add(leg, mover === 'walker', Math.min(until, end));
    }
  });
  return pieces;
}

function nearestVertex(track: Track, along: number): number {
  const { nextVertex: next } = pointAt(track, along);
  const [before = 0, after = 0] = track.distances.slice(next - 1, next + 1);
  return along - before < after - along ? next - 1 : next;
}

const MAX_MITER = 2;

/** Moves a line to the right of its direction, so that the way there and back stay apart. */
export function shiftRight(path: LatLng[], meters: number): LatLng[] {
  const points = path.filter(
    ({ lat, lng }, index) => lat !== path[index - 1]?.lat || lng !== path[index - 1]?.lng,
  );
  return points.map((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    if (!before && !after) return point;
    const into = before ? bearingBetween(before, point) : bearingBetween(point, after ?? point);
    const out = after ? bearingBetween(point, after) : into;
    const half = Math.atan2(Math.sin(out - into), Math.cos(out - into)) / 2;
    const miter = Math.min(MAX_MITER, 1 / Math.max(0.01, Math.cos(half)));
    return move(point, into + half + Math.PI / 2, meters * miter);
  });
}
