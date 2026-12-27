import type { LatLng, Maneuver, RoutePlan, TransitSegment } from '@app/contracts';

import { metersBetween } from '../../lib/geo';
import { createTrack, locate, moverAt } from './track';
import type { Track } from './track';

/** Half the width of the corridor that counts as being on the route. */
const CORRIDOR_METERS = 50;
/** Fixes in a row outside the corridor, so that a single GPS error does not cause a reroute. */
const OFF_ROUTE_FIXES = 3;
/** Fixes less accurate than this cannot tell one street from the next. */
const USABLE_ACCURACY_METERS = 100;
const ARRIVAL_METERS = 60;
/** Driving this far from a stop means that the visit is over. */
const DEPARTURE_METERS = 300;
const REROUTE_INTERVAL_MS = 10_000;
const RETRY_INTERVAL_MS = 15_000;
/** Renews traffic conditions, and with them the arrival times. */
const REFRESH_INTERVAL_MS = 5 * 60_000;

export type RerouteReason = 'offRoute' | 'departed' | 'skipped' | 'refresh';

export interface Fix {
  location: LatLng;
  accuracyMeters: number;
}

export interface NavigationState {
  status: 'driving' | 'visiting' | 'arrived';
  /** Covers the stops that remained when it was calculated. */
  route: RoutePlan;
  /** Arrival deadline of the trip, kept when the route is recalculated. */
  arriveBy: string | undefined;
  track: Track;
  /** Index in `route` of the stop being driven to or visited. */
  stopIndex: number;
  /** Stops already passed when `route` was calculated. */
  passedStops: number;
  /** Metres travelled along the track. */
  progress: number;
  fix: Fix | undefined;
  isSignalWeak: boolean;
  isSimulated: boolean;
  /** Location permission was refused, so no position will arrive. */
  isDenied: boolean;
  offRouteFixes: number;
  /** Set while a new route is being requested. */
  pending: { reason: RerouteReason } | undefined;
  failedReason: RerouteReason | undefined;
  /** Earliest time for the next automatic request. */
  nextRequestAt: number;
  routedAt: number;
  visitingSince: number;
  now: number;
}

export type NavigationAction =
  | {
      type: 'started';
      route: RoutePlan;
      at: number;
      isSimulated: boolean;
      /** Set for a trip that was under way before the page was closed. */
      resumed?: { arriveBy?: string | undefined; passedStops: number } | undefined;
    }
  | { type: 'positioned'; fix: Fix; at: number }
  | { type: 'signalLost' }
  | { type: 'denied' }
  | { type: 'continued' }
  | { type: 'skipped' }
  | { type: 'rerouted'; route: RoutePlan; at: number }
  | { type: 'rerouteFailed'; at: number }
  | { type: 'ended' };

export function navigationReducer(
  state: NavigationState | undefined,
  action: NavigationAction,
): NavigationState | undefined {
  if (action.type === 'started') {
    const { route, at, isSimulated, resumed } = action;
    return { ...start(route, at), isSimulated, ...resumed };
  }
  if (action.type === 'ended' || !state) return undefined;
  switch (action.type) {
    case 'positioned':
      return position(state, action.fix, action.at);
    case 'signalLost':
      return { ...state, isSignalWeak: true };
    case 'denied':
      return { ...state, isDenied: true };
    case 'continued':
      return state.status === 'visiting' ? leaveStop(state, 'departed') : state;
    case 'skipped':
      return isLastStop(state) || state.status === 'arrived' ? state : leaveStop(state, 'skipped');
    case 'rerouted':
      // Arriving while the request was under way makes its answer irrelevant.
      if (state.status !== 'driving') return { ...state, pending: undefined };
      return {
        ...start(action.route, action.at),
        arriveBy: state.arriveBy,
        passedStops: state.passedStops + state.stopIndex,
        fix: state.fix,
        isSimulated: state.isSimulated,
        nextRequestAt: action.at + REROUTE_INTERVAL_MS,
      };
    case 'rerouteFailed':
      return {
        ...state,
        pending: undefined,
        failedReason: state.pending?.reason,
        nextRequestAt: action.at + RETRY_INTERVAL_MS,
      };
  }
}

const start = (route: RoutePlan, at: number): NavigationState => ({
  status: 'driving',
  route,
  arriveBy: route.deadline?.at,
  track: createTrack(route),
  stopIndex: 0,
  passedStops: 0,
  progress: 0,
  fix: undefined,
  isSignalWeak: false,
  isSimulated: false,
  isDenied: false,
  offRouteFixes: 0,
  pending: undefined,
  failedReason: undefined,
  nextRequestAt: at,
  routedAt: at,
  visitingSince: at,
  now: at,
});

const isLastStop = ({ stopIndex, route }: NavigationState) => stopIndex === route.stops.length - 1;

const leaveStop = (state: NavigationState, reason: RerouteReason): NavigationState => ({
  ...state,
  status: 'driving',
  progress: state.track.stopsAt[state.stopIndex] ?? state.progress,
  stopIndex: state.stopIndex + 1,
  offRouteFixes: 0,
  pending: { reason },
});

function position(previous: NavigationState, fix: Fix, at: number): NavigationState {
  if (previous.status === 'arrived') return previous;
  if (fix.accuracyMeters > USABLE_ACCURACY_METERS) {
    return { ...previous, isSignalWeak: true, now: at };
  }
  const state = { ...previous, fix, isSignalWeak: false, now: at };
  const stop = state.route.stops[state.stopIndex];
  if (!stop) return state;
  const metersToStop = metersBetween(fix.location, stop.place.location);

  if (state.status === 'visiting') {
    return metersToStop > DEPARTURE_METERS ? leaveStop(state, 'departed') : state;
  }

  const legEnd = state.track.stopsAt[state.stopIndex] ?? 0;
  const { along, offset } = locate(state.track, fix.location, legStart(state), legEnd);
  const isOnRoute = offset <= CORRIDOR_METERS + Math.min(fix.accuracyMeters, CORRIDOR_METERS);

  if (metersToStop <= ARRIVAL_METERS || (isOnRoute && legEnd - along <= ARRIVAL_METERS)) {
    return {
      ...state,
      status: isLastStop(state) ? 'arrived' : 'visiting',
      progress: legEnd,
      offRouteFixes: 0,
      pending: undefined,
      failedReason: undefined,
      visitingSince: at,
    };
  }

  const next = isOnRoute
    ? {
        ...state,
        progress: along,
        offRouteFixes: 0,
        failedReason: state.failedReason === 'offRoute' ? undefined : state.failedReason,
      }
    : { ...state, offRouteFixes: state.offRouteFixes + 1 };
  const reason = rerouteReason(next);
  return reason ? { ...next, pending: { reason } } : next;
}

function rerouteReason(state: NavigationState): RerouteReason | undefined {
  if (state.pending || state.now < state.nextRequestAt) return undefined;
  const { mode } = state.route;
  // A new plan made on board would begin with a walk to some other bus.
  if (mode === 'transit' && moverAt(state.track, state.progress) === 'bus') return undefined;
  if (state.offRouteFixes >= OFF_ROUTE_FIXES) return 'offRoute';
  if (state.failedReason) return state.failedReason;
  // Only driving times change with the traffic.
  if (mode !== 'drive') return undefined;
  return state.now - state.routedAt >= REFRESH_INTERVAL_MS ? 'refresh' : undefined;
}

const legStart = ({ track, stopIndex }: NavigationState) => track.stopsAt[stopIndex - 1] ?? 0;

export interface StopEstimate {
  /** Position in the whole trip, matching the number on the map. */
  tripIndex: number;
  stop: RoutePlan['stops'][number];
  secondsAway: number;
  arriveAt: string;
}

export interface TransitStep {
  kind: 'walk' | 'ride';
  /** The ride under way, or the next one to catch. */
  ride: Extract<TransitSegment, { kind: 'ride' }> | undefined;
}

export interface NavigationEstimate {
  /** Share of the current drive that is complete, from 0 to 1. */
  legProgress: number;
  metersToStop: number;
  /** Next instruction before the stop. Absent on the last stretch or without directions. */
  nextManeuver: (Maneuver & { metersAway: number }) | undefined;
  /** What to do now on a trip by bus. */
  transitStep: TransitStep | undefined;
  stops: StopEstimate[];
  /** Time left at the destination, negative when late. Set only for a trip with a deadline. */
  slackSeconds: number | undefined;
}

/** Remaining distances and arrival times, scaled from the provider's figures for each leg. */
export function estimate(state: NavigationState): NavigationEstimate {
  const { route, track, stopIndex, status, now } = state;
  const legLength = (track.stopsAt[stopIndex] ?? 0) - legStart(state);
  const remaining =
    status === 'driving' && legLength > 0
      ? ((track.stopsAt[stopIndex] ?? 0) - state.progress) / legLength
      : 0;
  const currentLeg = route.legs[stopIndex];

  let seconds = 0;
  const stops = route.stops.slice(stopIndex).map((stop, offset): StopEstimate => {
    const index = stopIndex + offset;
    if (offset === 0) {
      seconds = remaining * (currentLeg?.travelSeconds ?? 0);
      // A bus keeps to its timetable, however far along the traveller is.
      if (route.mode === 'transit' && status === 'driving' && currentLeg) {
        seconds = Math.max(seconds, (Date.parse(currentLeg.arriveAt) - now) / 1000);
      }
    } else {
      seconds += route.legs[index]?.travelSeconds ?? 0;
    }
    const secondsAway = seconds;
    const isVisitingNow = offset === 0 && status === 'visiting';
    const visited = isVisitingNow ? (now - state.visitingSince) / 1000 : 0;
    seconds += Math.max(0, stop.durationMinutes * 60 - visited);
    return {
      tripIndex: state.passedStops + index,
      stop,
      secondsAway,
      arriveAt: new Date(now + secondsAway * 1000).toISOString(),
    };
  });
  const arriveAt = stops.at(-1)?.arriveAt;
  const drivenMeters = (1 - remaining) * (currentLeg?.distanceMeters ?? 0);
  const transitStep =
    status === 'driving' ? findTransitStep(currentLeg?.segments, drivenMeters) : undefined;
  const nextManeuver =
    status === 'driving' && !transitStep
      ? currentLeg?.maneuvers?.find(({ metersIntoLeg }) => metersIntoLeg > drivenMeters)
      : undefined;
  return {
    slackSeconds:
      state.arriveBy && arriveAt
        ? (Date.parse(state.arriveBy) - Date.parse(arriveAt)) / 1000
        : undefined,
    transitStep,
    nextManeuver: nextManeuver && {
      ...nextManeuver,
      metersAway: nextManeuver.metersIntoLeg - drivenMeters,
    },
    legProgress: 1 - remaining,
    metersToStop: remaining * (currentLeg?.distanceMeters ?? 0),
    stops,
  };
}

function findTransitStep(
  segments: TransitSegment[] | undefined,
  travelledMeters: number,
): TransitStep | undefined {
  if (!segments) return undefined;
  let covered = 0;
  for (const [index, segment] of segments.entries()) {
    if (segment.kind === 'wait') continue;
    covered += segment.distanceMeters;
    if (covered <= travelledMeters && index < segments.length - 1) continue;
    const ride = segments.slice(index).find((later) => later.kind === 'ride');
    return { kind: segment.kind, ride };
  }
  return undefined;
}
