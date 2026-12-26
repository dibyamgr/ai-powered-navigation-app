import { z } from 'zod';

import type { TransitSegment } from '@app/contracts';

const stop = z.object({ name: z.string() });

/** Fields of a route step that matter for a timetable. Zero values are omitted by Google. */
export const GoogleTransitStepSchema = z.object({
  distanceMeters: z.number().default(0),
  staticDuration: z
    .string()
    .regex(/^\d+(\.\d+)?s$/)
    .default('0s'),
  transitDetails: z
    .object({
      stopDetails: z.object({
        departureStop: stop,
        arrivalStop: stop,
        departureTime: z.iso.datetime({ offset: true }),
        arrivalTime: z.iso.datetime({ offset: true }),
      }),
      headsign: z.string().default(''),
      transitLine: z.object({ name: z.string().default(''), nameShort: z.string().default('') }),
    })
    .optional(),
});

/**
 * Arranges the steps of one leg along the clock. Google's duration starts with the last possible
 * departure and leaves out the time before it, so waiting is worked out from the timetable.
 */
export function toSegments(
  steps: z.infer<typeof GoogleTransitStepSchema>[],
  departAt: Date,
): TransitSegment[] {
  const segments: TransitSegment[] = [];
  let clock = departAt.getTime();
  for (const { distanceMeters, staticDuration, transitDetails } of steps) {
    if (!transitDetails) {
      const seconds = Math.round(Number.parseFloat(staticDuration));
      clock += seconds * 1000;
      const previous = segments.at(-1);
      if (previous?.kind === 'walk') {
        previous.seconds += seconds;
        previous.distanceMeters += Math.round(distanceMeters);
      } else if (seconds > 0) {
        segments.push({ kind: 'walk', seconds, distanceMeters: Math.round(distanceMeters) });
      }
      continue;
    }
    const { stopDetails, headsign, transitLine } = transitDetails;
    const leavesAt = Date.parse(stopDetails.departureTime);
    const arrivesAt = Date.parse(stopDetails.arrivalTime);
    const waited = Math.round((leavesAt - clock) / 1000);
    if (waited > 0) segments.push({ kind: 'wait', seconds: waited });
    segments.push({
      kind: 'ride',
      seconds: Math.max(0, Math.round((arrivesAt - leavesAt) / 1000)),
      distanceMeters: Math.round(distanceMeters),
      line: transitLine.nameShort || transitLine.name || 'Bus',
      towards: headsign,
      from: stopDetails.departureStop.name,
      to: stopDetails.arrivalStop.name,
      departAt: new Date(leavesAt).toISOString(),
      arriveAt: new Date(arrivesAt).toISOString(),
    });
    clock = arrivesAt;
  }
  return segments;
}
