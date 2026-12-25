import { expect, it } from 'vitest';

import { atClockTime, dayOf, describeSlack, relaxedDeadline, toClockTime } from './deadline';

const noon = new Date(2026, 11, 22, 12, 0, 30);

it('takes a clock time on the chosen day and never moves one that has passed', () => {
  expect(atClockTime('16:30', 'today', noon)).toBe(new Date(2026, 11, 22, 16, 30).toISOString());
  expect(atClockTime('12:00', 'today', noon)).toBeUndefined();
  expect(atClockTime('12:00', 'tomorrow', noon)).toBe(new Date(2026, 11, 23, 12).toISOString());
  expect(atClockTime('', 'today', noon)).toBeUndefined();
  expect(toClockTime(new Date(2026, 11, 22, 16, 30).toISOString())).toBe('16:30');
  expect(dayOf(new Date(2026, 11, 22, 23, 59).toISOString(), noon)).toBe('today');
  expect(dayOf(new Date(2026, 11, 23, 0, 0).toISOString(), noon)).toBe('tomorrow');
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
