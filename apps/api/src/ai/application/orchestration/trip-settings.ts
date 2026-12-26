import type { TravelMode } from '@app/contracts';

import type { Timing } from '../../../modules/routing/application/route-service';
import { clockTime } from '../tools/trip-time';

/** What the traveller can say in words or set with the controls; the latest of the two applies. */
export interface TripSettings extends Timing {
  mode: TravelMode;
}

const isSameTime = (a: string | undefined, b: string | undefined) =>
  a === b || (a !== undefined && b !== undefined && Date.parse(a) === Date.parse(b));

const isSame = (a: TripSettings, b: TripSettings) =>
  a.mode === b.mode && isSameTime(a.departAt, b.departAt) && isSameTime(a.arriveBy, b.arriveBy);

/**
 * Entry for the conversation when the controls were used since the last message. Without it the
 * model could take up a time from an older message again.
 */
export function describeControlChange(
  known: TripSettings,
  current: TripSettings,
  timeZone: string,
): string | undefined {
  if (isSame(known, current)) return undefined;
  const clock = (at: string) => clockTime(new Date(at), timeZone);
  const times = [
    current.departAt && `leave at ${clock(current.departAt)}`,
    current.arriveBy && `arrive by ${clock(current.arriveBy)}`,
  ].filter(Boolean);
  const when = times.join(', ') || 'leave now, no deadline';
  return `Set with the controls: ${when}, travel mode ${current.mode}.`;
}
