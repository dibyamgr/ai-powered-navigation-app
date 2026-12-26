import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { RoutePlan } from '@app/contracts';

import { metersBetween } from '../../lib/geo';
import type { Fix } from './navigation-state';
import { SimulatedDrive } from './position-source';
import { createTrack, locate } from './track';

const [from, to] = [
  { lat: 47.56, lng: -52.72 },
  { lat: 47.57, lng: -52.72 },
];
const route: RoutePlan = {
  source: 'fake',
  mode: 'drive',
  origin: { location: from },
  stops: [],
  legs: [],
  path: [from, to],
  departAt: '',
  departure: 'now',
  distanceMeters: 1113,
  travelSeconds: 111,
  totalSeconds: 111,
};
const track = createTrack(route);
const offset = (fix: Fix | undefined) =>
  fix ? locate(track, fix.location, 0, 2000).offset : Number.NaN;

let fixes: Fix[];
let drive: SimulatedDrive;
let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  fixes = [];
  drive = new SimulatedDrive(route);
  stop = drive.subscribe({ onFix: (fix) => fixes.push(fix), onFailure: vi.fn() });
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

it('follows the route to its end', () => {
  vi.advanceTimersByTime(60_000);
  expect(Math.max(...fixes.map(offset))).toBeLessThan(1);
  expect(metersBetween(fixes.at(-1)?.location ?? from, to)).toBeLessThan(1);
});

it('waits at a stop', () => {
  vi.advanceTimersByTime(1000);
  drive.setWaiting(true);
  vi.advanceTimersByTime(5000);
  expect(fixes.at(-1)).toEqual(fixes[1]);
});

it('leaves the route on a wrong turn until it gets a new one', () => {
  vi.advanceTimersByTime(1000);
  drive.takeWrongTurn();
  vi.advanceTimersByTime(2000);
  expect(offset(fixes.at(-1))).toBeGreaterThan(100);
  drive.follow(route);
  vi.advanceTimersByTime(500);
  expect(offset(fixes.at(-1))).toBeLessThan(1);
});
