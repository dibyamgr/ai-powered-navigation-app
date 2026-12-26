import { useMutation } from '@tanstack/react-query';
import { useReducer, useState } from 'react';

import { RoutePlanSchema } from '@app/contracts';
import type { RoutePlan, RouteRequest, TravelMode } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';
import type { StartPoint } from '../location/start-point';
import type { TripRevision } from './deadline-notice';
import { draftStopsReducer, toRouteRequest } from './draft-stops';

export const fetchRoute = (body: RouteRequest) =>
  apiRequest('/api/routes', RoutePlanSchema, { method: 'POST', body });

const isSameRequest = (a: RouteRequest | undefined, b: RouteRequest | undefined) =>
  a !== undefined && JSON.stringify(a) === JSON.stringify(b);

export function useTripPlanner(start: StartPoint | undefined) {
  const [stops, dispatch] = useReducer(draftStopsReducer, []);
  const [arriveBy, setArriveBy] = useState<string>();
  const [mode, setMode] = useState<TravelMode>('drive');
  const planning = useMutation({ mutationFn: fetchRoute });
  const [adopted, setAdopted] = useState<{ request: RouteRequest; route: RoutePlan }>();

  const request =
    start && stops.length > 0 ? toRouteRequest(start, stops, mode, arriveBy) : undefined;
  // An edited trip must never be shown with the times of its earlier version.
  const isCurrent = isSameRequest(planning.variables, request);
  const adoptedRoute = isSameRequest(adopted?.request, request) ? adopted?.route : undefined;

  const route = (isCurrent ? planning.data : undefined) ?? adoptedRoute;

  /** Takes over a route the server has already calculated for this start. */
  const adoptRoute = (from: StartPoint, route: RoutePlan) => {
    const adoptedStops = draftStopsReducer([], { type: 'replaced', stops: route.stops });
    const deadline = route.deadline?.at;
    dispatch({ type: 'replaced', stops: route.stops });
    setArriveBy(deadline);
    setMode(route.mode);
    setAdopted({ request: toRouteRequest(from, adoptedStops, route.mode, deadline), route });
  };

  /** Applies a change the user chose for a late trip, then plans it again. */
  const reviseRoute = (from: StartPoint, route: RoutePlan, revision: TripRevision) => {
    const kept = route.stops.filter((_stop, index) => !revision.removeStops.includes(index));
    dispatch({ type: 'replaced', stops: kept });
    setArriveBy(revision.arriveBy);
    setMode(route.mode);
    const revised = draftStopsReducer([], { type: 'replaced', stops: kept });
    // A failure is held by the mutation and shown with the trip.
    planning.mutate(toRouteRequest(from, revised, route.mode, revision.arriveBy));
  };

  /** A route already on screen is calculated again; a trip still being put together is not. */
  const changeMode = (next: TravelMode) => {
    setMode(next);
    if (!start || !route || next === mode) return;
    planning.mutate(toRouteRequest(start, stops, next, arriveBy));
  };

  return {
    stops,
    dispatch,
    arriveBy,
    setArriveBy,
    request,
    route,
    mode,
    setMode,
    changeMode,
    error: isCurrent ? planning.error : null,
    isPlanning: planning.isPending,
    planRoute: planning.mutateAsync,
    adoptRoute,
    reviseRoute,
  };
}
