import { describe, expect, it } from 'vitest';

import { RouteRequestSchema } from './route';
import { SaveTripRequestSchema } from './saved-trip';
import { MAX_STOPS } from './trip-plan';

const stop = { placeId: 'fake:fuel', category: 'fuel', durationMinutes: 5 };
const origin = { source: 'manual', location: { lat: 47.56, lng: -52.71 } };
const accepts = (input: object) => RouteRequestSchema.safeParse(input).success;

describe('RouteRequestSchema', () => {
  it('requires between one destination and the stop limit', () => {
    const withStops = (length: number) =>
      accepts({ origin, stops: Array.from({ length }, () => stop) });
    expect(withStops(0)).toBe(false);
    expect(withStops(1)).toBe(true);
    expect(withStops(MAX_STOPS + 1)).toBe(true);
    expect(withStops(MAX_STOPS + 2)).toBe(false);
  });

  it('discards coordinates supplied for a place and drives by default', () => {
    const parsed = RouteRequestSchema.parse({
      origin: { source: 'place', placeId: 'fake:cafe', location: { lat: 1, lng: 1 } },
      stops: [{ ...stop, location: { lat: 1, lng: 1 } }],
    });
    expect(parsed).toEqual({
      origin: { source: 'place', placeId: 'fake:cafe' },
      stops: [stop],
      mode: 'drive',
    });
  });
});

it('rejects a blank trip title', () => {
  expect(SaveTripRequestSchema.safeParse({ title: '  ', origin, stops: [stop] }).success).toBe(
    false,
  );
});
