import type { Maneuver, RouteLeg, TransitSegment } from '@app/contracts';

interface ScheduledLeg {
  distanceMeters: number;
  travelSeconds: number;
  /** Time spent at the place where this leg ends. */
  visitMinutes: number;
  maneuvers?: Maneuver[] | undefined;
  segments?: TransitSegment[] | undefined;
}

export interface Schedule {
  legs: RouteLeg[];
  distanceMeters: number;
  travelSeconds: number;
  totalSeconds: number;
}

/** A visit delays every later arrival; time spent at the destination is not part of the journey. */
export function buildSchedule(legs: ScheduledLeg[], departAt: Date): Schedule {
  let distanceMeters = 0;
  let travelSeconds = 0;
  let visitSeconds = 0;

  const scheduled = legs.map((leg, index) => {
    distanceMeters += leg.distanceMeters;
    travelSeconds += leg.travelSeconds;
    const elapsed = travelSeconds + visitSeconds;
    if (index < legs.length - 1) visitSeconds += leg.visitMinutes * 60;
    return {
      distanceMeters: leg.distanceMeters,
      travelSeconds: leg.travelSeconds,
      arriveAt: new Date(departAt.getTime() + elapsed * 1000).toISOString(),
      ...(leg.maneuvers && { maneuvers: leg.maneuvers }),
      ...(leg.segments && { segments: leg.segments }),
    };
  });

  return {
    legs: scheduled,
    distanceMeters,
    travelSeconds,
    totalSeconds: travelSeconds + visitSeconds,
  };
}
