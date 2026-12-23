import { MAX_STOPS } from '@app/contracts';
import type { Place, RoutePlan, RouteRequest, StopCategory } from '@app/contracts';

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

const DEFAULT_VISIT_MINUTES: Record<StopCategory, number> = {
  fuel: 5,
  charging: 30,
  pharmacy: 10,
  coffee: 10,
  food: 40,
  grocery: 25,
  parking: 5,
  other: 15,
};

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
      return action.stops.map((stop) => ({ ...stop, id: crypto.randomUUID() }));
  }
}

export function toRouteRequest(start: StartPoint, stops: DraftStop[]): RouteRequest {
  return {
    origin: toRouteOrigin(start),
    stops: stops.map(({ place, category, durationMinutes }, index) => ({
      placeId: place.placeId,
      category,
      // The journey ends on arrival, so a visit at the destination is not part of it.
      durationMinutes: index === stops.length - 1 ? 0 : durationMinutes,
    })),
  };
}
