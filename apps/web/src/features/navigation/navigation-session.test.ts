import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { Place, RoutePlan } from '@app/contracts';

import { metersBetween, move } from '../../lib/geo';
import type { VehiclePose } from '../map/vehicle';
import { NavigationSession } from './navigation-session';

const START = { lat: 47.56, lng: -52.72 };
const CORNER = move(START, 0, 500);
const END = move(CORNER, Math.PI / 2, 500);
const place: Place = {
  placeId: 'end',
  name: 'End',
  address: '',
  location: END,
  openNow: 'unknown',
  accessibleParking: 'unknown',
  source: 'fake',
};
/** 500 m north, then 500 m east. */
const route: RoutePlan = {
  source: 'fake',
  mode: 'drive',
  origin: { location: START },
  stops: [{ category: 'other', durationMinutes: 0, place }],
  legs: [{ distanceMeters: 1000, travelSeconds: 100, arriveAt: '' }],
  path: [START, CORNER, END],
  departAt: '',
  departure: 'now',
  distanceMeters: 1000,
  travelSeconds: 100,
  totalSeconds: 100,
};

let report: PositionCallback;
let isMotionReduced: boolean;
let session: NavigationSession;
let poses: VehiclePose[];
const requestRoute = vi.fn<() => Promise<RoutePlan>>();
const positionAt = (location: { lat: number; lng: number }) => {
  report({
    coords: { latitude: location.lat, longitude: location.lng, accuracy: 5 },
  } as GeolocationPosition);
};

beforeEach(() => {
  vi.useFakeTimers();
  isMotionReduced = false;
  poses = [];
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      clearWatch: vi.fn(),
      watchPosition: (onFix: PositionCallback) => {
        report = onFix;
        return 1;
      },
    },
  });
  session = new NavigationSession(requestRoute, () => isMotionReduced);
  session.vehicle.subscribe((pose) => poses.push(pose));
  session.start(route);
});
afterEach(() => {
  session.end();
  vi.useRealTimers();
  requestRoute.mockReset();
});

it('glides between positions in small steps instead of jumping', () => {
  vi.advanceTimersByTime(1000);
  positionAt(move(START, 0, 60));
  vi.advanceTimersByTime(1000);
  const steps = poses
    .slice(1)
    .map((pose, index) => metersBetween(poses[index]?.location ?? START, pose.location));
  expect(poses.length).toBeGreaterThan(40);
  expect(Math.max(...steps)).toBeLessThan(2);
  expect(metersBetween(START, session.vehicle.pose.location)).toBeCloseTo(60, 0);
});

it('follows the bend of the road between two positions and turns with it', () => {
  positionAt(move(START, 0, 480));
  vi.advanceTimersByTime(3000);
  poses.length = 0;
  positionAt(move(CORNER, Math.PI / 2, 60));
  vi.advanceTimersByTime(4000);
  const nearestToCorner = Math.min(...poses.map((pose) => metersBetween(pose.location, CORNER)));
  expect(nearestToCorner).toBeLessThan(2);
  expect(session.vehicle.pose.heading).toBeCloseTo(90, 0);
});

it('stops drawing once the vehicle stands still', () => {
  positionAt(move(START, 0, 60));
  vi.advanceTimersByTime(5000);
  const drawn = poses.length;
  vi.advanceTimersByTime(5000);
  expect(poses).toHaveLength(drawn);
  expect(vi.getTimerCount()).toBe(0);
});

it('moves without animation when reduced motion is preferred', () => {
  isMotionReduced = true;
  vi.advanceTimersByTime(1000);
  poses.length = 0;
  positionAt(move(START, 0, 60));
  vi.advanceTimersByTime(1000);
  expect(poses).toHaveLength(1);
});

it('ignores a new route that arrives after the drive has ended', async () => {
  let answer: (route: RoutePlan) => void = () => undefined;
  requestRoute.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  for (const east of [200, 220, 240]) positionAt(move(move(START, 0, 200), Math.PI / 2, east));
  expect(requestRoute).toHaveBeenCalledTimes(1);
  session.end();
  answer(route);
  await vi.advanceTimersByTimeAsync(0);
  expect(session.getState()).toBeUndefined();
});
