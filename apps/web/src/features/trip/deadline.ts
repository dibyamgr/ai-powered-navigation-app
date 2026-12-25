import type { DeadlineCheck, RoutePlan } from '@app/contracts';

import { formatDuration, formatTime } from '../../lib/format';

const STEP_MS = 5 * 60_000;
/** Within this time a clock time is unambiguous without its day. */
const HALF_DAY_MS = 12 * 60 * 60_000;
/** A trip that should have started this long ago needs new times. */
const OUTDATED_AFTER_MS = 5 * 60_000;

export type Day = 'today' | 'tomorrow';

/** This HH:MM on the given day of the user's calendar, or nothing when it has already passed. */
export function atClockTime(time: string, day: Day, now = new Date()): string | undefined {
  const [hours, minutes] = time.split(':').map(Number);
  if (hours === undefined || minutes === undefined) return undefined;
  const at = new Date(now);
  if (day === 'tomorrow') at.setDate(at.getDate() + 1);
  at.setHours(hours, minutes, 0, 0);
  return at > now ? at.toISOString() : undefined;
}

export const dayOf = (iso: string, now = new Date()): Day =>
  new Date(iso).toDateString() === now.toDateString() ? 'today' : 'tomorrow';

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

export const isOutdated = ({ departAt }: RoutePlan, now: Date): boolean =>
  now.getTime() - Date.parse(departAt) > OUTDATED_AFTER_MS;
