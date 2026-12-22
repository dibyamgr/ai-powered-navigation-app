import { describe, expect, it } from 'vitest';

import { LatLngSchema } from '@app/contracts';

import { pan, project } from './schematic-map';

const center = { lat: 47.5615, lng: -52.7126 };

describe('schematic map projection', () => {
  it('moves the centre onto the projected position of a point', () => {
    const target = { lat: 47.58, lng: -52.69 };
    const { x, y } = project(target, center);
    const moved = pan(center, x, y);
    expect(moved.lat).toBeCloseTo(target.lat, 6);
    expect(moved.lng).toBeCloseTo(target.lng, 6);
  });

  it('keeps coordinates valid across the antimeridian and near the poles', () => {
    const wrapped = pan({ lat: 0, lng: 179.99 }, 500, 0);
    expect(wrapped.lng).toBeCloseTo(-179.96, 6);
    expect(LatLngSchema.safeParse(pan(center, 1e9, -1e9)).success).toBe(true);
  });
});
