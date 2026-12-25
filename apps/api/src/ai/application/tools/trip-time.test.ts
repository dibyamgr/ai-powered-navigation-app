import { describe, expect, it } from 'vitest';

import { nextOccurrence, resolveTime, spokenTime } from './trip-time';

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

describe('a time with or without a day', () => {
  // 6:43 PM in St. John's.
  const EVENING = '2026-12-22T22:13:00Z';
  const resolve = (time: string, day: 'today' | 'tomorrow' | null, now = EVENING) =>
    resolveTime(time, day, 'America/St_Johns', new Date(now))?.toISOString();

  it('does not move a time that has passed to the next day', () => {
    expect(resolve('18:00', null)).toBeUndefined();
    expect(resolve('18:00', 'today')).toBeUndefined();
    expect(resolve('18:00', 'tomorrow')).toBe('2026-12-23T21:30:00.000Z');
  });

  it('accepts later today, and the coming night or morning', () => {
    expect(resolve('20:00', null)).toBe('2026-12-22T23:30:00.000Z');
    expect(resolve('00:30', null)).toBe('2026-12-23T04:00:00.000Z');
    expect(resolve('06:00', null)).toBe('2026-12-23T09:30:00.000Z');
  });

  it('finds tomorrow, also for midnight and for a time that is still ahead today', () => {
    expect(resolve('20:00', 'tomorrow')).toBe('2026-12-23T23:30:00.000Z');
    expect(resolve('00:00', 'tomorrow')).toBe('2026-12-23T03:30:00.000Z');
  });

  it('writes a time the way people read it', () => {
    expect(['00:05', '12:00', '18:30'].map(spokenTime)).toEqual([
      '12:05 AM',
      '12:00 PM',
      '6:30 PM',
    ]);
  });
});
