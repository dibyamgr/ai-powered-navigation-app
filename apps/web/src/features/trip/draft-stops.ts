import { DEFAULT_VISIT_MINUTES, MAX_STOPS } from '@app/contracts';
import type { Place, RoutePlan, RouteRequest, StopCategory, TravelMode } from '@app/contracts';

import { toRouteOrigin } from '../location/start-point';
import type { StartPoint } from '../location/start-point';

/** Intermediate stops plus the destination. */
export const MAX_PLACES = MAX_STOPS + 1;

export interface DraftStop {
  id: string;
  place: Place;
  category: StopCategory;
  durationMinutes: number;
}

export type DraftStopsAction =
  | { type: 'added'; place: Place; category: StopCategory }
  | { type: 'removed'; id: string }
  | { type: 'moved'; id: string; by: -1 | 1 }
  | { type: 'durationChanged'; id: string; minutes: number }
  | { type: 'replaced'; stops: RoutePlan['stops'] };

export function draftStopsReducer(stops: DraftStop[], action: DraftStopsAction): DraftStop[] {
  switch (action.type) {
    case 'added': {
      if (stops.length >= MAX_PLACES) return stops;
      const { place, category } = action;
      return [
        ...stops,
        {
          id: crypto.randomUUID(),
          place,
          category,
          durationMinutes: DEFAULT_VISIT_MINUTES[category],
        },
      ];
    }
    case 'removed':
      return stops.filter((stop) => stop.id !== action.id);
    case 'moved': {
      const from = stops.findIndex((stop) => stop.id === action.id);
      const moved = stops[from];
      const to = from + action.by;
      if (!moved || to < 0 || to >= stops.length) return stops;
      return stops.toSpliced(from, 1).toSpliced(to, 0, moved);
    }
    case 'durationChanged':
      return stops.map((stop) =>
        stop.id === action.id ? { ...stop, durationMinutes: action.minutes } : stop,
      );
    case 'replaced':
      return action.stops.map((stop, index) => ({
        ...stop,
        id: crypto.randomUUID(),
        // A route has no visit at its destination, which can still become a stop on the way.
        durationMinutes:
          index === action.stops.length - 1 && stop.durationMinutes === 0
            ? DEFAULT_VISIT_MINUTES[stop.category]
            : stop.durationMinutes,
      }));
  }
}

/** When to leave or arrive. Without either, the trip starts now. */
export type TripTiming = Pick<RouteRequest, 'departAt' | 'arriveBy'>;

/** Everything about a trip that can be said to the assistant or set with the controls. */
export interface TripSettings {
  timing: TripTiming;
  mode: TravelMode;
}

/** The times that were asked for. A departure that the server worked out is not one of them. */
export const timingOf = ({ departure, departAt, deadline }: RoutePlan): TripTiming => ({
  departAt: departure === 'chosen' ? departAt : undefined,
  arriveBy: deadline?.at,
});

export const isSameTiming = (a: TripTiming, b: TripTiming) =>
  a.departAt === b.departAt && a.arriveBy === b.arriveBy;

export function toRouteRequest(
  start: StartPoint,
  stops: DraftStop[],
  mode: TravelMode,
  { departAt, arriveBy }: TripTiming = {},
): RouteRequest {
  return {
    origin: toRouteOrigin(start),
    stops: stops.map(({ place, category, durationMinutes }, index) => ({
      placeId: place.placeId,
      category,
      // The journey ends on arrival, so a visit at the destination is not part of it.
      durationMinutes: index === stops.length - 1 ? 0 : durationMinutes,
    })),
    departAt,
    arriveBy,
    mode,
  };
}
