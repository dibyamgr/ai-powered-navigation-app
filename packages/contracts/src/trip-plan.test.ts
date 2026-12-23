import { describe, expect, it } from 'vitest';

import { PlaceSchema } from './place';
import { MAX_STOPS, TripPlanSchema } from './trip-plan';

const FUEL = '3f1c2f0e-6f0b-4c53-9a55-0d6f3b0c1a01';
const COFFEE = '3f1c2f0e-6f0b-4c53-9a55-0d6f3b0c1a02';
const UNKNOWN = '3f1c2f0e-6f0b-4c53-9a55-0d6f3b0c1a99';

const place = {
  placeId: 'fake:place',
  name: 'Example place',
  address: '1 Example Road',
  location: { lat: 47.56, lng: -52.75 },
  source: 'fake',
};
const stop = (id: string) => ({ id, place, category: 'other', durationMinutes: 10 });
const plan = (overrides: object = {}) => ({
  origin: { location: { lat: 47.5, lng: -52.7 }, source: 'manual', label: 'Start' },
  stops: [stop(FUEL), stop(COFFEE)],
  destination: place,
  constraints: [],
  ...overrides,
});
const accepts = (overrides: object) => TripPlanSchema.safeParse(plan(overrides)).success;

describe('PlaceSchema', () => {
  it('reports missing attributes as unknown', () => {
    expect(PlaceSchema.parse(place)).toMatchObject({
      openNow: 'unknown',
      accessibleParking: 'unknown',
    });
  });

  it('requires a provider place ID', () => {
    expect(PlaceSchema.safeParse({ ...place, placeId: '' }).success).toBe(false);
  });
});

describe('TripPlanSchema', () => {
  it('accepts stops with valid constraints', () => {
    expect(
      accepts({
        constraints: [
          { type: 'arrive_by', strength: 'must', at: '2026-12-23T16:30:00-03:30' },
          { type: 'stop_before', strength: 'prefer', firstStopId: FUEL, thenStopId: COFFEE },
        ],
      }),
    ).toBe(true);
  });

  it.each([
    ['duplicate stop IDs', { stops: [stop(FUEL), stop(FUEL)] }],
    [
      'too many stops',
      { stops: Array.from({ length: MAX_STOPS + 1 }, () => stop(crypto.randomUUID())) },
    ],
    [
      'a constraint on an unknown stop',
      { constraints: [{ type: 'open_on_arrival', strength: 'must', stopId: UNKNOWN }] },
    ],
    [
      'a stop that precedes itself',
      {
        constraints: [
          { type: 'stop_before', strength: 'must', firstStopId: FUEL, thenStopId: FUEL },
        ],
      },
    ],
    [
      'a deadline without a time zone',
      { constraints: [{ type: 'arrive_by', strength: 'must', at: '2026-12-23T16:30:00' }] },
    ],
    ['a constraint without a strength', { constraints: [{ type: 'max_detour', minutes: 10 }] }],
  ])('rejects %s', (_name, overrides) => {
    expect(accepts(overrides)).toBe(false);
  });
});
