import { expect, it } from 'vitest';

import { nextOccurrence } from './deadline-time';

const next = (time: string, now: string, zone = 'America/St_Johns') =>
  nextOccurrence(time, zone, new Date(now)).toISOString();

it.each([
  ['later today', '16:30', '2026-12-22T17:10:20Z', '2026-12-22T20:00:00.000Z'],
  ['after midnight', '00:15', '2026-12-23T02:56:00Z', '2026-12-23T03:45:00.000Z'],
  ['already past today', '16:30', '2026-12-23T02:56:00Z', '2026-12-23T20:00:00.000Z'],
  ['across the change to summer time', '09:00', '2026-03-08T03:00:00Z', '2026-03-08T11:30:00.000Z'],
])('finds a time that is %s', (_case, time, now, expected) => {
  expect(next(time, now)).toBe(expected);
});
