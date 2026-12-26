import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { Place, RoutePlan } from '@app/contracts';

import { move } from '../../lib/geo';
import { forgetActiveTrip, keepActiveTrip, readActiveTrip } from './active-trip';
import { NavigationSession } from './navigation-session';

const START = { lat: 47.56, lng: -52.72 };
const CAFE = move(START, 0, 1000);
const CLINIC = move(START, 0, 2000);
const DEADLINE = '2026-12-26T22:00:00.000Z';
const place = (name: string, location: Place['location']): Place => ({
  placeId: `id-${name}`,
  name,
  address: '',
  location,
  openNow: 'unknown',
  accessibleParking: 'unknown',
  source: 'google',
});
const leg = { distanceMeters: 1000, travelSeconds: 100, arriveAt: DEADLINE };
const route: RoutePlan = {
  source: 'google',
  mode: 'drive',
  origin: { location: START },
  stops: [
    { category: 'coffee', durationMinutes: 10, place: place('Cafe', CAFE) },
    { category: 'other', durationMinutes: 0, place: place('Clinic', CLINIC) },
  ],
  legs: [leg, leg],
  path: [START, CAFE, CLINIC],
  departAt: DEADLINE,
  departure: 'now',
  distanceMeters: 2000,
  travelSeconds: 200,
  totalSeconds: 800,
  deadline: { at: DEADLINE, slackSeconds: 60, alternatives: [] },
};
const clinicOnly = { placeId: 'id-Clinic', category: 'other', durationMinutes: 0 };

let report: PositionCallback;
let session: NavigationSession;
let stopKeeping: () => void;
const moveTo = (location: Place['location']) => {
  report({
    coords: { latitude: location.lat, longitude: location.lng, accuracy: 5 },
  } as GeolocationPosition);
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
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
  session = new NavigationSession(
    () => new Promise(() => undefined),
    () => true,
  );
  stopKeeping = keepActiveTrip(session);
});
afterEach(() => {
  stopKeeping();
  session.end();
  vi.useRealTimers();
});

it('keeps the stops ahead and the deadline, and goes on to the next stop after a visit', () => {
  session.start(route);
  expect(readActiveTrip()).toMatchObject({
    stops: [{ placeId: 'id-Cafe' }, clinicOnly],
    arriveBy: DEADLINE,
    passedStops: 0,
  });
  moveTo(CAFE);
  expect(session.getState()?.status).toBe('visiting');
  expect(readActiveTrip()).toMatchObject({ stops: [clinicOnly], passedStops: 1 });
});

it('stores neither positions nor details of the places', () => {
  session.start(route);
  moveTo(move(START, 0, 200));
  const stored = localStorage.getItem('wayfinder.activeTrip');
  expect(stored).toContain('id-Cafe');
  expect(stored).not.toMatch(/lat|lng|47\.|"Cafe|name/);
});

it('forgets the trip when it ends, on arrival and after half a day', () => {
  session.start(route);
  session.end();
  expect(readActiveTrip()).toBeUndefined();

  session.start(route);
  moveTo(CAFE);
  session.continueTrip();
  moveTo(CLINIC);
  expect(session.getState()?.status).toBe('arrived');
  expect(readActiveTrip()).toBeUndefined();

  session.start(route);
  vi.advanceTimersByTime(13 * 60 * 60_000);
  expect(readActiveTrip()).toBeUndefined();
});

it('ignores simulated trips and unreadable data', () => {
  session.simulate(route);
  expect(readActiveTrip()).toBeUndefined();
  localStorage.setItem('wayfinder.activeTrip', '{"trip":{"stops":[]},"savedAt":1}');
  expect(readActiveTrip()).toBeUndefined();
  localStorage.setItem('wayfinder.activeTrip', 'not json');
  expect(readActiveTrip()).toBeUndefined();
  forgetActiveTrip();
});

it('resumes with the numbers and the deadline of the whole trip', () => {
  session.resume(
    {
      ...route,
      stops: route.stops.slice(1),
      legs: [leg],
      path: [CAFE, CLINIC],
      deadline: undefined,
    },
    { stops: [], mode: 'drive', arriveBy: DEADLINE, passedStops: 1 },
  );
  expect(session.getState()).toMatchObject({
    status: 'driving',
    passedStops: 1,
    arriveBy: DEADLINE,
    isSimulated: false,
  });
});
