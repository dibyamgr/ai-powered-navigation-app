import { expect, it } from 'vitest';

import type { LatLng, RoutePlan } from '@app/contracts';

import { metersBetween, move, toMeters } from '../../lib/geo';
import { createTrack, moverAt } from '../navigation/track';
import { routePieces, shiftRight } from './route-pieces';

const START: LatLng = { lat: 47.56, lng: -52.72 };
const north = (meters: number) => move(START, 0, meters);
const stop = (location: LatLng) =>
  ({
    category: 'other',
    durationMinutes: 0,
    place: { placeId: 'x', name: 'X', address: '', location, source: 'fake' },
  }) as RoutePlan['stops'][number];

const ride = { kind: 'ride', seconds: 100, distanceMeters: 800 } as const;
const walk = { kind: 'walk', seconds: 80, distanceMeters: 100 } as const;
/** By bus to a stop 1 km north, then on foot for another kilometre. */
const route = {
  mode: 'transit',
  path: [0, 100, 900, 1000, 2000].map(north),
  stops: [stop(north(1000)), stop(north(2000))],
  legs: [
    { distanceMeters: 1000, segments: [walk, { kind: 'wait', seconds: 60 }, ride, walk] },
    { distanceMeters: 1000, segments: [{ ...walk, distanceMeters: 1000 }] },
  ],
} as RoutePlan;

it('splits a route by leg and by way of moving, without gaps', () => {
  const pieces = routePieces(route);
  expect(pieces.map(({ leg, isWalked, from, to }) => [leg, isWalked, from, to])).toEqual([
    [0, true, 0, 1],
    [0, false, 1, 2],
    [0, true, 2, 3],
    [1, true, 3, 4],
  ]);
  expect(pieces[0]?.color).not.toBe(pieces[3]?.color);
});

it('changes the marker where the traveller boards and leaves the bus', () => {
  const track = createTrack(route);
  expect([50, 500, 950, 1500].map((along) => moverAt(track, along))).toEqual([
    'walker',
    'bus',
    'walker',
    'walker',
  ]);
  expect(moverAt(createTrack({ ...route, mode: 'drive', legs: [] }), 0)).toBe('car');
});

it('keeps the way there and the way back on opposite sides of the road', () => {
  const there = [north(0), north(500), north(1000)];
  const [out] = shiftRight(there, 10).slice(1);
  const [back] = shiftRight(there.toReversed(), 10).slice(1);
  if (!out || !back) throw new Error('Missing points');
  expect(toMeters(out, north(500)).x).toBeCloseTo(10, 1);
  expect(metersBetween(out, back)).toBeCloseTo(20, 1);
});

it('survives repeated points and sharp turns', () => {
  const path = [north(0), north(0), north(100), north(0)];
  for (const [index, point] of shiftRight(path, 5).entries()) {
    const from = [north(0), north(100), north(0)][index] ?? START;
    expect(metersBetween(point, from)).toBeLessThanOrEqual(10.01);
  }
});
