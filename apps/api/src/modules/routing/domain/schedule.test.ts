import { expect, it } from 'vitest';

import { buildSchedule } from './schedule';

it('delays later arrivals by each visit but not by time at the destination', () => {
  const schedule = buildSchedule(
    [
      { distanceMeters: 1000, travelSeconds: 120, visitMinutes: 10 },
      { distanceMeters: 2000, travelSeconds: 240, visitMinutes: 45 },
    ],
    new Date('2026-12-22T12:00:00Z'),
  );
  expect(schedule.legs.map((leg) => leg.arriveAt)).toEqual([
    '2026-12-22T12:02:00.000Z',
    '2026-12-22T12:16:00.000Z',
  ]);
  expect(schedule).toMatchObject({ distanceMeters: 3000, travelSeconds: 360, totalSeconds: 960 });
});
