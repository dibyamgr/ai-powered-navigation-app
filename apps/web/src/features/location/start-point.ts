import type { LatLng, Place, RouteOrigin } from '@app/contracts';

export type StartPoint =
  | { source: 'device'; location: LatLng; accuracyMeters: number }
  | { source: 'manual'; location: LatLng }
  | { source: 'place'; location: LatLng; place: Place };

export const toRouteOrigin = (point: StartPoint): RouteOrigin =>
  point.source === 'place'
    ? { source: 'place', placeId: point.place.placeId }
    : { source: point.source, location: point.location };

export type LocationFailure = 'denied' | 'unavailable' | 'timeout';

export interface StartPointState {
  point?: StartPoint | undefined;
  request: { status: 'idle' | 'pending' } | { status: 'failed'; reason: LocationFailure };
}

export type StartPointAction =
  | { type: 'requested' }
  | { type: 'located'; location: LatLng; accuracyMeters: number }
  | { type: 'failed'; reason: LocationFailure }
  | { type: 'chosen'; point: StartPoint };

export const initialStartPointState: StartPointState = { request: { status: 'idle' } };

export function startPointReducer(
  state: StartPointState,
  action: StartPointAction,
): StartPointState {
  switch (action.type) {
    case 'requested':
      return { ...state, request: { status: 'pending' } };
    case 'chosen':
      return {
        point: action.point,
        // A denial stays on record so that the browser prompt is not offered again.
        request: state.request.status === 'pending' ? { status: 'idle' } : state.request,
      };
    case 'located':
      // A late device fix must not replace a point chosen while the request was pending.
      if (state.request.status !== 'pending') return state;
      return {
        point: {
          source: 'device',
          location: action.location,
          accuracyMeters: action.accuracyMeters,
        },
        request: { status: 'idle' },
      };
    case 'failed':
      if (state.request.status !== 'pending') return state;
      return { ...state, request: { status: 'failed', reason: action.reason } };
  }
}
