import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RouteRequestSchema } from '@app/contracts';
import type { Place, RoutePlan, RouteRequest } from '@app/contracts';

import { App } from './app';

const place = (id: string, name: string, lng: number): Place => ({
  placeId: `fake:${id}`,
  name,
  address: 'Sample address',
  location: { lat: 47.56, lng },
  openNow: 'yes',
  accessibleParking: 'unknown',
  source: 'fake',
});
const FUEL = place('fuel', 'Harbour Fuel', -52.72);
const CLINIC = place('clinic', 'North Clinic', -52.73);
const PLACES = [FUEL, CLINIC];
const TRIP_ID = '3f1c2f0e-6f0b-4c53-9a55-0d6f3b0c1a01';
const NOW = '2026-12-22T12:00:00.000Z';
const summary = { id: TRIP_ID, title: 'Clinic visit', stopCount: 2, createdAt: NOW };

const find = (id: string) => {
  const found = PLACES.find((item) => item.placeId === id);
  if (!found) throw new Error(`Unknown place ${id}`);
  return found;
};
const planFor = ({ origin, stops }: RouteRequest): RoutePlan => ({
  source: 'fake',
  origin:
    origin.source === 'place'
      ? { location: find(origin.placeId).location, place: find(origin.placeId) }
      : { location: origin.location },
  stops: stops.map(({ placeId, ...stop }) => ({ ...stop, place: find(placeId) })),
  legs: stops.map(() => ({ distanceMeters: 2500, travelSeconds: 300, arriveAt: NOW })),
  path: stops.map(({ placeId }) => find(placeId).location),
  departAt: NOW,
  distanceMeters: 2500 * stops.length,
  travelSeconds: 300 * stops.length,
  totalSeconds: 300 * stops.length,
});

interface Call {
  method: string;
  path: string;
  body: unknown;
  key: string | null;
}
let calls: Call[];
let failures: Record<string, number>;
let failureCode: string;
let savedOrigin: RouteRequest['origin'];
let hasSavedTrip: boolean;

function respond({ method, path, body }: Call): Response {
  const route = `${method} ${path}`;
  if (failures[route]) {
    failures[route] -= 1;
    return Response.json(
      { error: { code: failureCode, message: 'Service down.', requestId: '1' } },
      { status: 503 },
    );
  }
  switch (route) {
    case 'POST /api/session':
      return Response.json({ expiresAt: NOW });
    case 'POST /api/places/search':
      return Response.json({ places: PLACES });
    case 'POST /api/routes':
      return Response.json(planFor(RouteRequestSchema.parse(body)));
    case 'GET /api/trips':
      return Response.json({ trips: hasSavedTrip ? [summary] : [] });
    case 'POST /api/trips':
      return Response.json(summary, { status: 201 });
    case `GET /api/trips/${TRIP_ID}`:
      return Response.json({
        ...summary,
        source: 'fake',
        route: {
          origin: savedOrigin,
          stops: [
            { placeId: FUEL.placeId, category: 'fuel', durationMinutes: 5 },
            { placeId: CLINIC.placeId, category: 'other', durationMinutes: 0 },
          ],
        },
      });
    case `DELETE /api/trips/${TRIP_ID}`:
      hasSavedTrip = false;
      return new Response(null, { status: 204 });
    default:
      throw new Error(`Unexpected request ${route}`);
  }
}

const callsTo = (method: string, path: string) =>
  calls.filter((call) => call.method === method && call.path === path);
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const addPlace = async (name: string) => {
  await press('Fuel');
  await userEvent.click(await screen.findByRole('button', { name: `Add ${name}` }));
};
const planTrip = async () => {
  await press('Choose on map');
  await press('Set start here');
  await addPlace(FUEL.name);
  await addPlace(CLINIC.name);
  await press('Show route');
  await screen.findByText(/driving/);
};

beforeEach(() => {
  calls = [];
  failures = {};
  failureCode = 'PROVIDER_UNAVAILABLE';
  hasSavedTrip = false;
  savedOrigin = { source: 'device', location: { lat: 47.5, lng: -52.7 } };
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    const call = {
      method: init.method ?? 'GET',
      path,
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      key: new Headers(init.headers).get('Idempotency-Key'),
    };
    calls.push(call);
    return Promise.resolve(respond(call));
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('planning a trip', () => {
  it('shows the route on the map and labels sample data', async () => {
    await planTrip();
    expect(screen.getByTestId('route-line')).toBeTruthy();
    expect(screen.getAllByTestId('stop-marker')).toHaveLength(2);
    expect(screen.getByText(/these places are invented/)).toBeTruthy();
  });

  it('removes outdated times when the stops change', async () => {
    await planTrip();
    await press('Move North Clinic earlier');

    expect(screen.queryByText(/driving/)).toBeNull();
    expect(screen.queryByTestId('route-line')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save trip' })).toBeNull();
    const [first] = within(screen.getByRole('list', { name: 'Stops' })).getAllByRole('listitem');
    expect(first?.textContent).toContain('North Clinic');
  });

  it('keeps the stops after a map outage and allows a retry', async () => {
    failures['POST /api/routes'] = 1;
    await press('Choose on map');
    await press('Set start here');
    await addPlace(FUEL.name);
    await press('Show route');
    expect((await screen.findByRole('alert')).textContent).toBe('Service down.');
    expect(screen.getByRole('button', { name: 'Remove Harbour Fuel' })).toBeTruthy();

    await press('Show route');
    expect(await screen.findByText(/driving/)).toBeTruthy();
  });

  it('accepts a searched start point', async () => {
    await userEvent.type(screen.getByLabelText('Or search for a start'), 'clinic{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Start at North Clinic' }));
    await addPlace(FUEL.name);
    await press('Show route');
    await screen.findByText(/driving/);
    expect(callsTo('POST', '/api/routes')[0]?.body).toMatchObject({
      origin: { source: 'place', placeId: CLINIC.placeId },
    });
  });
});

describe('saved trips', () => {
  it('saves only on request and reuses the key when retrying', async () => {
    await planTrip();
    expect(callsTo('POST', '/api/trips')).toHaveLength(0);

    failures['POST /api/trips'] = 1;
    await press('Save trip');
    await screen.findByText('Service down.');
    await press('Save trip');
    await screen.findByText(/Saved as/);

    const keys = callsTo('POST', '/api/trips').map((call) => call.key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[0]).toBe(keys[1]);
  });
});

describe('an existing saved trip', () => {
  beforeEach(async () => {
    cleanup();
    hasSavedTrip = true;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>,
    );
    await press('Saved trips');
    await screen.findByText('Clinic visit');
  });

  it('reopens with a fresh route, even when it began at a device position', async () => {
    await press('Open Clinic visit');
    expect(await screen.findByText(/driving/)).toBeTruthy();
    expect(screen.getByText('Point chosen on the map')).toBeTruthy();
  });

  it('explains why a sample trip cannot be opened with another provider', async () => {
    failures['POST /api/routes'] = 1;
    failureCode = 'PLACE_NOT_FOUND';
    await press('Open Clinic visit');
    expect((await screen.findByRole('alert')).textContent).toMatch(/invented sample places/);
  });

  it('is deleted only after a second confirmation', async () => {
    await press('Delete Clinic visit');
    expect(callsTo('DELETE', `/api/trips/${TRIP_ID}`)).toHaveLength(0);
    await press('Delete this trip');
    expect(await screen.findByText(/Trips you save appear here/)).toBeTruthy();
  });
});
