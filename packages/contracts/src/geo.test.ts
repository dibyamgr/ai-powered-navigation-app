import { describe, expect, it } from 'vitest';

import { LatLngSchema } from './geo';

describe('LatLngSchema', () => {
  it('accepts a valid coordinate', () => {
    expect(LatLngSchema.parse({ lat: 47.5615, lng: -52.7126 })).toEqual({
      lat: 47.5615,
      lng: -52.7126,
    });
  });

  it.each([
    { lat: 91, lng: 0 },
    { lat: 0, lng: -181 },
    { lat: Number.NaN, lng: 0 },
    { lat: '47.5', lng: -52.7 },
  ])('rejects out-of-range or non-numeric input %o', (input) => {
    expect(LatLngSchema.safeParse(input).success).toBe(false);
  });
});
