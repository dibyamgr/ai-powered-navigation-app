/** Limits the extra route requests made for a late trip. */
const MAX_SINGLE_REMOVALS = 3;

export const slackSeconds = (arriveAt: string, deadline: string): number =>
  Math.round((Date.parse(deadline) - Date.parse(arriveAt)) / 1000);

/** Kept free before a deadline, so that a small delay does not make the trip late. */
const MARGIN_MS = 5 * 60_000;
const MINUTE_MS = 60_000;

/** When to leave so that a trip of this length arrives shortly before the deadline. */
export function latestDeparture(departAt: string, arriveAt: string, deadline: string): Date {
  const tripMs = Date.parse(arriveAt) - Date.parse(departAt);
  const latest = Date.parse(deadline) - tripMs - MARGIN_MS;
  return new Date(Math.floor(latest / MINUTE_MS) * MINUTE_MS);
}

/**
 * Sets of stop positions worth leaving out when a trip is late: the longest visits one at a time,
 * then every stop before the destination. The destination itself is never left out.
 */
export function removalCandidates(stops: { durationMinutes: number }[]): number[][] {
  const intermediate = stops
    .slice(0, -1)
    .map(({ durationMinutes }, index) => ({ durationMinutes, index }));
  const single = intermediate
    .toSorted((a, b) => b.durationMinutes - a.durationMinutes)
    .slice(0, MAX_SINGLE_REMOVALS)
    .map(({ index }) => [index]);
  return intermediate.length > 1 ? [...single, intermediate.map(({ index }) => index)] : single;
}

interface Option {
  removeStops: number[];
  slackSeconds: number;
}

const MAX_ALTERNATIVES = 2;

/** Options that meet the deadline come first, those that keep more stops before the others. */
export const bestAlternatives = <T extends Option>(options: T[]): T[] =>
  options
    .toSorted(
      (a, b) =>
        Number(b.slackSeconds >= 0) - Number(a.slackSeconds >= 0) ||
        (a.slackSeconds >= 0 ? a.removeStops.length - b.removeStops.length : 0) ||
        b.slackSeconds - a.slackSeconds,
    )
    .slice(0, MAX_ALTERNATIVES);
