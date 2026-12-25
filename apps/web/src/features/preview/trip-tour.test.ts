import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { LatLng, RoutePlan } from '@app/contracts';

import { move } from '../../lib/geo';
import { TripTour } from './trip-tour';

const START: LatLng = { lat: 47.56, lng: -52.72 };
const CORNER = move(START, 0, 2000);
const END = move(CORNER, Math.PI / 2, 2000);

const stop = (location: LatLng): RoutePlan['stops'][number] => ({
  category: 'other',
  durationMinutes: 0,
  place: {
    placeId: 'a',
    name: 'A',
    address: '',
    location,
    openNow: 'unknown',
    accessibleParking: 'unknown',
    source: 'fake',
  },
});
const leg = { distanceMeters: 2000, travelSeconds: 200, arriveAt: '' };
const route: RoutePlan = {
  source: 'fake',
  mode: 'drive',
  origin: { location: START },
  stops: [stop(CORNER), stop(END)],
  legs: [leg, leg],
  path: [START, CORNER, END],
  departAt: '',
  departure: 'now',
  distanceMeters: 4000,
  travelSeconds: 400,
  totalSeconds: 400,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
});

it('travels the whole route once, turning with the road', () => {
  const tour = new TripTour(route);
  expect(tour.pose.heading).toBeCloseTo(0, 0);
  tour.play();
  vi.advanceTimersByTime((tour.seconds * 1000) / 4);
  expect(tour.stopIndex).toBe(0);
  vi.advanceTimersByTime(tour.seconds * 1000);
  expect(tour.isPlaying).toBe(false);
  expect(tour.stopIndex).toBe(1);
  expect(tour.pose.location.lng).toBeCloseTo(END.lng, 5);
  expect(tour.pose.heading).toBeCloseTo(90, 0);
});

it('holds its place when paused and starts over after the end', () => {
  const tour = new TripTour(route);
  tour.play();
  vi.advanceTimersByTime(3000);
  tour.pause();
  const { elapsed } = tour;
  vi.advanceTimersByTime(3000);
  expect(tour.elapsed).toBe(elapsed);

  tour.seek(tour.seconds);
  tour.play();
  expect(tour.elapsed).toBe(0);
  expect(tour.isPlaying).toBe(true);
});
