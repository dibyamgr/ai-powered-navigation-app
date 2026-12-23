import { expect, it } from 'vitest';

import { describeSlack, nextClockTime, relaxedDeadline, toClockTime } from './deadline';

const noon = new Date(2026, 11, 22, 12, 0, 30);

it('takes a clock time as later today, or tomorrow once it has passed', () => {
  expect(nextClockTime('16:30', noon)).toBe(new Date(2026, 11, 22, 16, 30).toISOString());
  expect(nextClockTime('12:00', noon)).toBe(new Date(2026, 11, 23, 12, 0).toISOString());
  expect(nextClockTime('', noon)).toBeUndefined();
  expect(toClockTime(new Date(2026, 11, 22, 16, 30).toISOString())).toBe('16:30');
});

it('describes the time to spare or the delay', () => {
  const at = new Date().toISOString();
  expect(describeSlack(-720, at)).toMatch(/^12 min late for/);
  expect(describeSlack(300, at)).toMatch(/^On time for .*, 5 min to spare$/);
});

it('suggests a later deadline with at least five minutes of margin', () => {
  expect(relaxedDeadline('2026-12-22T16:42:00Z')).toBe('2026-12-22T16:50:00.000Z');
  expect(relaxedDeadline('2026-12-22T16:45:00Z')).toBe('2026-12-22T16:50:00.000Z');
});
