import { describe, expect, it } from 'vitest';

import { bestAlternatives, removalCandidates, slackSeconds } from './deadline';

const visits = (...minutes: number[]) => minutes.map((durationMinutes) => ({ durationMinutes }));

it('measures the time left, negative when late', () => {
  expect(slackSeconds('2026-12-22T16:25:00Z', '2026-12-22T16:30:00Z')).toBe(300);
  expect(slackSeconds('2026-12-22T16:42:00Z', '2026-12-22T13:00:00-03:30')).toBe(-720);
});

describe('stops to leave out', () => {
  it('tries the longest visits first, then all stops, and never the destination', () => {
    expect(removalCandidates(visits(5, 40, 10, 0))).toEqual([[1], [2], [0], [0, 1, 2]]);
  });

  it('keeps the number of route requests small for long trips', () => {
    expect(removalCandidates(visits(1, 2, 3, 4, 5, 6, 7, 0))).toHaveLength(4);
  });

  it('has nothing to suggest for a trip with a destination only', () => {
    expect(removalCandidates(visits(0))).toEqual([]);
  });

  it('prefers a plan that is on time and keeps more stops', () => {
    const late = { removeStops: [0], slackSeconds: -60 };
    const direct = { removeStops: [0, 1], slackSeconds: 900 };
    const single = { removeStops: [1], slackSeconds: 120 };
    expect(bestAlternatives([late, direct, single])).toEqual([single, direct]);
    expect(bestAlternatives([late, { removeStops: [1], slackSeconds: -30 }])[0]).toEqual({
      removeStops: [1],
      slackSeconds: -30,
    });
  });
});
