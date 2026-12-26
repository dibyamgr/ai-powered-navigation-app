import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { RouteRequestSchema } from '@app/contracts';
import type { Place, RoutePlan, RouteRequest } from '@app/contracts';

import type * as MapModule from '../features/map/map-surface';
import { App } from './app';

const mapRenders = vi.hoisted(() => vi.fn());
vi.mock('../features/map/map-surface', async (importOriginal) => {
  const { MapSurface } = await importOriginal<typeof MapModule>();
  return {
    MapSurface: (props: Parameters<typeof MapSurface>[0]) => {
      mapRenders();
      return <MapSurface {...props} />;
    },
  };
});

const NOW = '2026-12-22T12:00:00.000Z';
const START = { lat: 47.5615, lng: -52.7126 };
const place = (name: string, lat: number): Place => ({
  placeId: name,
  name,
  address: 'Sample address',
  location: { lat, lng: START.lng },
  openNow: 'yes',
  accessibleParking: 'unknown',
  source: 'fake',
});
const PLACES = [place('Harbour Fuel', 47.5815), place('North Clinic', 47.6015)];

function planFor({ origin, stops, mode }: RouteRequest): RoutePlan {
  const from = origin.source === 'place' ? START : origin.location;
  const planned = stops.flatMap(({ placeId, ...stop }) => {
    const found = PLACES.find((item) => item.placeId === placeId);
    return found ? [{ ...stop, place: found }] : [];
  });
  return {
    source: 'fake',
    mode,
    origin: { location: from },
    stops: planned,
    legs: planned.map(() => ({ distanceMeters: 2226, travelSeconds: 600, arriveAt: NOW })),
    path: [from, ...planned.map((stop) => stop.place.location)],
    departAt: NOW,
    departure: 'now',
    distanceMeters: 2226 * planned.length,
    travelSeconds: 600 * planned.length,
    totalSeconds: 600 * planned.length,
  };
}

let routeRequests: RouteRequest[];
let isRouteFailing: boolean;
let report: PositionCallback;
let fail: PositionErrorCallback | null | undefined;
const clearWatch = vi.fn();

const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const moveTo = (lat: number, lng = START.lng) =>
  act(async () => {
    report({
      coords: { latitude: lat, longitude: lng, accuracy: 8 },
    } as GeolocationPosition);
    await Promise.resolve();
  });

beforeEach(async () => {
  routeRequests = [];
  isRouteFailing = false;
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    if (path === '/api/session') return Promise.resolve(Response.json({ expiresAt: NOW }));
    if (path === '/api/places/search') return Promise.resolve(Response.json({ places: PLACES }));
    if (path === '/api/saved-places') return Promise.resolve(Response.json({ places: [] }));
    if (path === '/api/places/address') return Promise.resolve(new Response(null, { status: 503 }));
    if (path !== '/api/routes') throw new Error(`Unexpected request ${path}`);
    if (isRouteFailing) return Promise.reject(new Error('offline'));
    const request = RouteRequestSchema.parse(JSON.parse(init.body as string));
    routeRequests.push(request);
    return Promise.resolve(Response.json(planFor(request)));
  });
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      clearWatch,
      watchPosition: (onFix: PositionCallback, onError?: PositionErrorCallback | null) => {
        report = onFix;
        fail = onError;
        return 7;
      },
    },
  });

  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  await press('Choose on map');
  await press('Set start here');
  for (const { name } of PLACES) {
    await press('Fuel');
    await userEvent.click(await screen.findByRole('button', { name: `Add ${name}` }));
  }
  await press('Show route');
  await screen.findByText(/driving/);
});
afterEach(() => {
  cleanup();
  clearWatch.mockReset();
  vi.unstubAllGlobals();
});

it('shows progress to the next stop, then continues after the visit', async () => {
  await press('Start navigation');
  expect(screen.getByText('Waiting for your location…')).toBeTruthy();
  await moveTo(47.5715);
  expect(screen.getByRole('heading', { name: 'Harbour Fuel' })).toBeTruthy();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');
  expect(screen.getByText('5 min')).toBeTruthy();
  expect(screen.getByTestId('position-marker')).toBeTruthy();

  await moveTo(47.5814);
  expect(screen.getByText('You are at')).toBeTruthy();
  await press('Continue to next stop');
  expect(await screen.findByRole('heading', { name: 'North Clinic' })).toBeTruthy();
  expect(routeRequests.at(-1)?.stops.map((stop) => stop.placeId)).toEqual(['North Clinic']);

  await moveTo(47.6014);
  expect(screen.getByText('You have arrived at')).toBeTruthy();
  await press('Plan a new trip');
  expect(clearWatch).toHaveBeenCalledWith(7);
  expect(screen.getByRole('list', { name: 'Stops' }).textContent).toBe('');
  await press('Undo');
  expect(screen.getByRole('list', { name: 'Stops' }).textContent).toContain('North Clinic');
});

it('does not redraw the map component when the position changes', async () => {
  await press('Start navigation');
  await moveTo(47.5655);
  const before = mapRenders.mock.calls.length;
  for (const lat of [47.5665, 47.5675, 47.5685]) await moveTo(lat);
  expect(mapRenders.mock.calls.length).toBe(before);
});

it('finds a new route from the current position after a wrong turn', async () => {
  await press('Start navigation');
  await moveTo(47.5715);
  expect(routeRequests).toHaveLength(1);
  for (const lng of [-52.708, -52.706, -52.704]) await moveTo(47.5715, lng);
  expect(routeRequests).toHaveLength(2);
  expect(routeRequests[1]).toMatchObject({
    origin: { source: 'device', location: { lat: 47.5715, lng: -52.704 } },
    stops: [{ placeId: 'Harbour Fuel' }, { placeId: 'North Clinic' }],
  });
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
});

it('keeps guiding on the old route when no new one can be found', async () => {
  await press('Start navigation');
  isRouteFailing = true;
  for (const lng of [-52.708, -52.706, -52.704]) await moveTo(47.5715, lng);
  expect(await screen.findByText('No new route yet. Trying again shortly.')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Harbour Fuel' })).toBeTruthy();
});

it('returns to planning from the current position with the remaining stops', async () => {
  await press('Start navigation');
  await moveTo(47.5814);
  await press('Change trip');
  const stops = screen.getByRole('list', { name: 'Stops' }).textContent;
  expect(stops).toContain('North Clinic');
  expect(stops).not.toContain('Harbour Fuel');

  await press('Show route');
  expect(routeRequests.at(-1)?.origin).toEqual({
    source: 'device',
    location: { lat: 47.5814, lng: START.lng },
  });
});

it('explains why it cannot follow the position without permission', async () => {
  await press('Start navigation');
  act(() => fail?.({ code: 1 } as GeolocationPositionError));
  expect(screen.getByRole('alert').textContent).toMatch(/Location access is off/);
});

it('labels a simulated drive and never asks for the real position', async () => {
  const watch = vi.spyOn(navigator.geolocation, 'watchPosition');
  await press('Preview trip');
  await press('Simulate drive');
  expect(screen.getByText('Simulated trip, faster than real time')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Take a wrong turn' })).toBeTruthy();
  expect(watch).not.toHaveBeenCalled();
});
