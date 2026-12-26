import { useMutation } from '@tanstack/react-query';
import { useEffect, useReducer, useState } from 'react';

import { RoutePlanSchema } from '@app/contracts';
import type { RoutePlan, RouteRequest, TravelMode } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';
import type { StartPoint } from '../location/start-point';
import type { TripRevision } from './deadline-notice';
import { draftStopsReducer, isSameTiming, timingOf, toRouteRequest } from './draft-stops';
import type { DraftStop, DraftStopsAction, TripSettings, TripTiming } from './draft-stops';

/** Typing or several edits in a row change a trip many times, so the route waits for a pause. */
export const TYPING_PAUSE_MS = 700;

export const fetchRoute = (body: RouteRequest) =>
  apiRequest('/api/routes', RoutePlanSchema, { method: 'POST', body });

const isSameRequest = (a: RouteRequest | undefined, b: RouteRequest | undefined) =>
  a !== undefined && JSON.stringify(a) === JSON.stringify(b);

export function useTripPlanner(start: StartPoint | undefined) {
  const [stops, dispatch] = useReducer(draftStopsReducer, []);
  const [timing, setTiming] = useState<TripTiming>({});
  const [mode, setMode] = useState<TravelMode>('drive');
  const planning = useMutation({ mutationFn: fetchRoute });
  const [adopted, setAdopted] = useState<{ request: RouteRequest; route: RoutePlan }>();
  const [cleared, setCleared] = useState<{ stops: DraftStop[]; timing: TripTiming }>();
  const [isReplanDue, setIsReplanDue] = useState(false);

  const request =
    start && stops.length > 0 ? toRouteRequest(start, stops, mode, timing) : undefined;
  // An edited trip must never be shown with the times of its earlier version.
  const isCurrent = isSameRequest(planning.variables, request);
  const adoptedRoute = isSameRequest(adopted?.request, request) ? adopted?.route : undefined;

  const route = (isCurrent ? planning.data : undefined) ?? adoptedRoute;

  const { mutate } = planning;
  const requestKey = JSON.stringify(request);
  useEffect(() => {
    if (!isReplanDue) return;
    const timer = setTimeout(() => {
      setIsReplanDue(false);
      // Equal to `request`, which is a new object on every render.
      if (requestKey) mutate(JSON.parse(requestKey) as RouteRequest);
    }, TYPING_PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isReplanDue, requestKey, mutate]);

  /** Takes over a route the server has already calculated for this start. */
  const adoptRoute = (from: StartPoint, route: RoutePlan) => {
    const adoptedStops = draftStopsReducer([], { type: 'replaced', stops: route.stops });
    const asked = timingOf(route);
    dispatch({ type: 'replaced', stops: route.stops });
    setTiming(asked);
    setMode(route.mode);
    setAdopted({ request: toRouteRequest(from, adoptedStops, route.mode, asked), route });
  };

  /** Applies a change the user chose for a late trip, then plans it again. */
  const reviseRoute = (from: StartPoint, route: RoutePlan, revision: TripRevision) => {
    const kept = route.stops.filter((_stop, index) => !revision.removeStops.includes(index));
    dispatch({ type: 'replaced', stops: kept });
    setTiming(revision.timing);
    setMode(route.mode);
    const revised = draftStopsReducer([], { type: 'replaced', stops: kept });
    // A failure is held by the mutation and shown with the trip.
    planning.mutate(toRouteRequest(from, revised, route.mode, revision.timing));
  };

  /** Changes the stops and, like `changeSettings`, plans again when a route was on screen. */
  const editStops = (action: DraftStopsAction) => {
    dispatch(action);
    if (route || planning.isPending) setIsReplanDue(true);
  };

  /** A route already on screen is calculated again; a trip still being put together is not. */
  const changeSettings = (next: TripSettings) => {
    setTiming(next.timing);
    setMode(next.mode);
    if (!isSameTiming(next.timing, timing)) {
      if (route || planning.isPending) setIsReplanDue(true);
    } else if (start && route && next.mode !== mode && !isReplanDue) {
      planning.mutate(toRouteRequest(start, stops, next.mode, timing));
    }
  };

  return {
    stops,
    editStops,
    replaceStops: (stops: RoutePlan['stops']) => {
      dispatch({ type: 'replaced', stops });
    },
    timing,
    setTiming,
    changeSettings,
    request,
    route,
    mode,
    setMode,
    error: isCurrent ? planning.error : null,
    isPlanning: planning.isPending || isReplanDue,
    planRoute: planning.mutateAsync,
    adoptRoute,
    reviseRoute,
    /** Starts over. The start point and the way of travelling usually stay the same. */
    clear: () => {
      if (stops.length > 0) setCleared({ stops, timing });
      dispatch({ type: 'replaced', stops: [] });
      setTiming({});
      setIsReplanDue(false);
    },
    /** Offered only until a new trip has begun. */
    restore:
      cleared && stops.length === 0
        ? () => {
            dispatch({ type: 'replaced', stops: cleared.stops });
            setTiming(cleared.timing);
            setCleared(undefined);
          }
        : undefined,
  };
}
