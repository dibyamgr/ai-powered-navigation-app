import { useEffect, useReducer, useState } from 'react';

import type { RoutePlan } from '@app/contracts';

import { fetchRoute } from '../trip/use-trip-planner';
import { navigationReducer } from './navigation-state';
import { devicePositionSource, SimulatedDrive } from './position-source';
import type { PositionSource } from './position-source';

/**
 * Follows a route until it ends. Positions stay in this browser, except for the current one,
 * which is sent as the start point whenever a new route is needed.
 */
export function useNavigation() {
  const [state, dispatch] = useReducer(navigationReducer, undefined);
  const [source, setSource] = useState<PositionSource>();
  const [isDenied, setIsDenied] = useState(false);
  const drive = source instanceof SimulatedDrive ? source : undefined;

  useEffect(
    () =>
      source?.subscribe({
        onFix: (fix) => {
          dispatch({ type: 'positioned', fix, at: Date.now() });
        },
        onFailure: (failure) => {
          if (failure === 'denied') setIsDenied(true);
          else dispatch({ type: 'signalLost' });
        },
      }),
    [source],
  );

  const route = state?.route;
  useEffect(() => {
    if (route) drive?.follow(route);
  }, [drive, route]);

  const isDriving = state?.status === 'driving';
  useEffect(() => {
    drive?.setWaiting(!isDriving);
  }, [drive, isDriving]);

  const pending = state?.pending;
  useEffect(() => {
    if (!state?.pending) return;
    let isCurrent = true;
    fetchRoute({
      origin: {
        source: drive ? 'manual' : 'device',
        location: state.fix?.location ?? state.route.origin.location,
      },
      stops: state.route.stops
        .slice(state.stopIndex)
        .map(({ place, category, durationMinutes }) => ({
          placeId: place.placeId,
          category,
          durationMinutes,
        })),
    }).then(
      (received) => {
        if (isCurrent) dispatch({ type: 'rerouted', route: received, at: Date.now() });
      },
      () => {
        if (isCurrent) dispatch({ type: 'rerouteFailed', at: Date.now() });
      },
    );
    return () => {
      isCurrent = false;
    };
    // One request per `pending` object; later positions must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const begin = (planned: RoutePlan, from: PositionSource) => {
    setIsDenied(false);
    dispatch({ type: 'started', route: planned, at: Date.now() });
    setSource(from);
  };

  return {
    state,
    isDenied,
    isSimulated: drive !== undefined,
    start: (planned: RoutePlan) => {
      begin(planned, devicePositionSource);
    },
    simulate: (planned: RoutePlan) => {
      begin(planned, new SimulatedDrive(planned));
    },
    takeWrongTurn: () => {
      drive?.takeWrongTurn();
    },
    continueTrip: () => {
      dispatch({ type: 'continued' });
    },
    skipStop: () => {
      dispatch({ type: 'skipped' });
    },
    end: () => {
      setSource(undefined);
      dispatch({ type: 'ended' });
    },
  };
}
