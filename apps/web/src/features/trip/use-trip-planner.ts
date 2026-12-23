import { useMutation } from '@tanstack/react-query';
import { useReducer } from 'react';

import { RoutePlanSchema } from '@app/contracts';
import type { RouteRequest } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';
import type { StartPoint } from '../location/start-point';
import { draftStopsReducer, toRouteRequest } from './draft-stops';

export const fetchRoute = (body: RouteRequest) =>
  apiRequest('/api/routes', RoutePlanSchema, { method: 'POST', body });

const isSameRequest = (a: RouteRequest | undefined, b: RouteRequest | undefined) =>
  a !== undefined && JSON.stringify(a) === JSON.stringify(b);

export function useTripPlanner(start: StartPoint | undefined) {
  const [stops, dispatch] = useReducer(draftStopsReducer, []);
  const planning = useMutation({ mutationFn: fetchRoute });

  const request = start && stops.length > 0 ? toRouteRequest(start, stops) : undefined;
  // An edited trip must never be shown with the times of its earlier version.
  const isCurrent = isSameRequest(planning.variables, request);

  return {
    stops,
    dispatch,
    request,
    route: isCurrent ? planning.data : undefined,
    error: isCurrent ? planning.error : null,
    isPlanning: planning.isPending,
    planRoute: planning.mutateAsync,
  };
}
