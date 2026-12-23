import type { DeadlineCheck, RoutePlan } from '@app/contracts';

import { formatDuration, formatTime } from '../../lib/format';

const STEP_MS = 5 * 60_000;
/** Within this time a clock time is unambiguous without its day. */
const HALF_DAY_MS = 12 * 60 * 60_000;

/** The next moment at which the user's clock shows this HH:MM time. */
export function nextClockTime(time: string, now = new Date()): string | undefined {
  const [hours, minutes] = time.split(':').map(Number);
  if (hours === undefined || minutes === undefined) return undefined;
  const at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at.toISOString();
}

/** Value for a time input, in the user's own time zone. */
export const toClockTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function formatDeadline(iso: string, now = new Date()): string {
  const at = new Date(iso);
  if (Math.abs(at.getTime() - now.getTime()) < HALF_DAY_MS) return formatTime(iso);
  return `${at.toLocaleDateString([], { weekday: 'long' })} ${formatTime(iso)}`;
}

export const describeSlack = (slackSeconds: number, at: string): string =>
  slackSeconds < 0
    ? `${formatDuration(-slackSeconds)} late for ${formatDeadline(at)}`
    : `On time for ${formatDeadline(at)}, ${formatDuration(slackSeconds)} to spare`;

export const describeMargin = (slackSeconds: number): string =>
  slackSeconds < 0
    ? `still ${formatDuration(-slackSeconds)} late`
    : `${formatDuration(slackSeconds)} to spare`;

/** A deadline the trip can meet as planned, with a few minutes for the user to set off. */
export const relaxedDeadline = (arriveAt: string): string =>
  new Date(Math.ceil((Date.parse(arriveAt) + STEP_MS) / STEP_MS) * STEP_MS).toISOString();

export function removedNames(
  route: RoutePlan,
  { removeStops }: DeadlineCheck['alternatives'][number],
): string {
  const names = removeStops.flatMap((index) => route.stops[index]?.place.name ?? []);
  return new Intl.ListFormat('en', { type: 'conjunction' }).format(names);
}
