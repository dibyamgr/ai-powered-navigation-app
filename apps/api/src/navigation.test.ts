import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ApiErrorSchema,
  PlaceSchema,
  PlaceSearchResultSchema,
  RoutePlanSchema,
  SavedTripSchema,
  TripListSchema,
  TripSummarySchema,
} from '@app/contracts';

import { MappingProviderError } from './modules/places/application/mapping-provider';
import { FakeMappingProvider } from './modules/places/infrastructure/fake-mapping-provider';
import * as schema from './platform/db/schema';
import { createTestApi } from './testing/test-api';

const api = createTestApi();
const { db, buildApp, startSession } = api;

const start = { lat: 47.5615, lng: -52.7126 };
const route = {
  origin: { source: 'manual', location: start },
  stops: [
    { placeId: 'fake:harbour-fuel', category: 'fuel', durationMinutes: 5 },
    { placeId: 'fake:north-clinic', category: 'other', durationMinutes: 0 },
  ],
};
const trip = { title: 'Clinic visit', ...route, mode: 'transit' };
const errorCode = (body: unknown) => ApiErrorSchema.parse(body).error.code;

let cookie: string;
const post = (path: string, body: object, app = buildApp()) =>
  request(app).post(path).set('Cookie', cookie).send(body);
const save = (body: object = trip, key: string = crypto.randomUUID()) =>
  post('/api/trips', body).set('Idempotency-Key', key);
const list = async () => {
  const response = await request(buildApp()).get('/api/trips').set('Cookie', cookie).expect(200);
  return TripListSchema.parse(response.body).trips;
};

beforeAll(api.migrate);
beforeEach(async () => {
  await api.reset();
  ({ cookie } = await startSession());
});
afterAll(api.close);

it.each([
  ['post', '/api/places/search'],
  ['post', '/api/places/lookup'],
  ['post', '/api/routes'],
  ['post', '/api/trips'],
  ['get', '/api/trips'],
  ['get', `/api/trips/${crypto.randomUUID()}`],
  ['delete', `/api/trips/${crypto.randomUUID()}`],
  ['delete', '/api/trips'],
] as const)('requires a session for %s %s', async (method, path) => {
  await request(buildApp())[method](path).expect(401);
});

describe('place search', () => {
  it('returns matches nearest first and keeps the query out of the logs', async () => {
    const response = await post('/api/places/search', { query: 'pharmacy', near: start });
    const { places } = PlaceSearchResultSchema.parse(response.body);
    expect(places.map((place) => place.name)).toEqual(['Quay Pharmacy', 'Lantern Pharmacy']);
    expect(api.logs()).not.toMatch(/pharmacy|47\.5615/i);
  });

  it('rejects an empty query', async () => {
    const response = await post('/api/places/search', { query: ' ' }).expect(400);
    expect(errorCode(response.body)).toBe('VALIDATION_FAILED');
  });

  it('limits map requests more tightly than others', async () => {
    const app = buildApp({ mapRequestsPerMinute: 1 });
    await post('/api/places/search', { query: 'fuel' }, app).expect(200);
    await post('/api/routes', route, app).expect(429);
    await request(app).get('/api/trips').set('Cookie', cookie).expect(200);
  });
});

describe('place lookup', () => {
  it('returns one place by its ID, or says that it is unknown', async () => {
    const found = await post('/api/places/lookup', { placeId: 'fake:harbour-fuel' }).expect(200);
    expect(PlaceSchema.parse(found.body).name).toBe('Harbour Fuel');
    const missing = await post('/api/places/lookup', { placeId: 'invented' }).expect(404);
    expect(errorCode(missing.body)).toBe('PLACE_NOT_FOUND');
  });
});

describe('routes', () => {
  it('returns one timed leg per stop with totals that include visits', async () => {
    const response = await post('/api/routes', route).expect(200);
    const plan = RoutePlanSchema.parse(response.body);
    expect(plan.stops.map((stop) => stop.place.name)).toEqual(['Harbour Fuel', 'North Clinic']);
    expect(plan.legs).toHaveLength(2);
    expect(plan.totalSeconds).toBe(plan.travelSeconds + 5 * 60);
    expect(plan.legs[1]?.arriveAt).toBe(
      new Date(Date.parse(plan.departAt) + plan.totalSeconds * 1000).toISOString(),
    );
    expect(plan.source).toBe('fake');
  });

  it('drives unless told otherwise, and takes longer on foot', async () => {
    const plan = async (body: object) =>
      RoutePlanSchema.parse((await post('/api/routes', body).expect(200)).body);
    const [drive, walk] = [await plan(route), await plan({ ...route, mode: 'walk' })];
    expect([drive.mode, walk.mode]).toEqual(['drive', 'walk']);
    expect(walk.travelSeconds).toBeGreaterThan(drive.travelSeconds * 5);
  });

  it('looks for each bus once the visit before it has ended', async () => {
    const maps = new FakeMappingProvider();
    const compute = vi.spyOn(maps, 'computeRoute');
    const body = { ...route, mode: 'transit' };
    const response = await post('/api/routes', body, buildApp({}, maps)).expect(200);
    const plan = RoutePlanSchema.parse(response.body);

    expect(compute.mock.calls.map(([points]) => points.length)).toEqual([2, 2]);
    const secondDeparture = compute.mock.calls[1]?.[1].departAt.getTime() ?? 0;
    expect(secondDeparture).toBe(Date.parse(plan.legs[0]?.arriveAt ?? '') + 5 * 60_000);
    for (const leg of plan.legs) {
      const seconds = leg.segments?.reduce((total, segment) => total + segment.seconds, 0);
      expect(seconds).toBe(leg.travelSeconds);
    }
  });

  it('starts from a searched place', async () => {
    const origin = { source: 'place', placeId: 'fake:spruce-library' };
    const response = await post('/api/routes', { ...route, origin }).expect(200);
    expect(RoutePlanSchema.parse(response.body).origin.place?.name).toBe('Spruce Library');
  });

  it('rejects a place the provider does not know', async () => {
    const stops = [{ placeId: 'invented', category: 'other', durationMinutes: 0 }];
    const response = await post('/api/routes', { ...route, stops }).expect(422);
    expect(errorCode(response.body)).toBe('PLACE_NOT_FOUND');
  });

  it('distinguishes an unreachable destination from an outage', async () => {
    const maps = new FakeMappingProvider();
    maps.computeRoute = () => Promise.resolve(undefined as never);
    const unreachable = await post('/api/routes', route, buildApp({}, maps)).expect(422);
    expect(errorCode(unreachable.body)).toBe('ROUTE_NOT_FOUND');

    maps.computeRoute = () => Promise.reject(new MappingProviderError('status 500'));
    const outage = await post('/api/routes', route, buildApp({}, maps)).expect(503);
    expect(errorCode(outage.body)).toBe('PROVIDER_UNAVAILABLE');
    expect(api.logs()).toContain('status 500');
  });
});

describe('saved trips', () => {
  it('saves, lists and returns a trip as references', async () => {
    const { id } = TripSummarySchema.parse((await save().expect(201)).body);
    expect(await list()).toMatchObject([{ id, title: 'Clinic visit', stopCount: 2 }]);

    const response = await request(buildApp()).get(`/api/trips/${id}`).set('Cookie', cookie);
    expect(SavedTripSchema.parse(response.body)).toMatchObject({
      id,
      source: 'fake',
      route: { ...route, mode: 'transit' },
    });
  });

  it('keeps a searched start as a place reference', async () => {
    const origin = { source: 'place', placeId: 'fake:spruce-library' };
    const { id } = TripSummarySchema.parse((await save({ ...trip, origin })).body);
    const response = await request(buildApp()).get(`/api/trips/${id}`).set('Cookie', cookie);
    expect(SavedTripSchema.parse(response.body).route.origin).toEqual(origin);
  });

  it('saves once when a request is repeated, even concurrently', async () => {
    const key = crypto.randomUUID();
    const responses = await Promise.all([save(trip, key), save(trip, key), save(trip, key)]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(responses.map((r) => TripSummarySchema.parse(r.body).id)).size).toBe(1);
    expect(await list()).toHaveLength(1);
  });

  it('rejects a reused key for a different trip and a missing key', async () => {
    const key = crypto.randomUUID();
    await save(trip, key).expect(201);
    const reused = await save({ ...trip, title: 'Other' }, key).expect(409);
    expect(errorCode(reused.body)).toBe('CONFLICT');
    await post('/api/trips', trip).expect(400);
    expect(await list()).toHaveLength(1);
  });

  it('deletes one trip or all trips together with their stops', async () => {
    const { id } = TripSummarySchema.parse((await save()).body);
    await save();
    await save();

    await request(buildApp()).delete(`/api/trips/${id}`).set('Cookie', cookie).expect(204);
    await request(buildApp()).get(`/api/trips/${id}`).set('Cookie', cookie).expect(404);
    expect(await db.$count(schema.stops)).toBe(4);

    await request(buildApp()).delete('/api/trips').set('Cookie', cookie).expect(204);
    expect(await list()).toEqual([]);
    expect(await db.$count(schema.stops)).toBe(0);
  });

  it('hides trips from other users', async () => {
    const { id } = TripSummarySchema.parse((await save()).body);
    const { cookie: stranger } = await startSession();
    await request(buildApp()).get(`/api/trips/${id}`).set('Cookie', stranger).expect(404);
    await request(buildApp()).delete(`/api/trips/${id}`).set('Cookie', stranger).expect(404);
    await request(buildApp()).delete('/api/trips').set('Cookie', stranger).expect(204);
    expect(await list()).toHaveLength(1);
  });
});
