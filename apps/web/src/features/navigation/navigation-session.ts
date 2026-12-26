import type { RoutePlan, RouteRequest } from '@app/contracts';

import type { ActiveTrip } from './active-trip';
import { navigationReducer } from './navigation-state';
import type { NavigationAction, NavigationState } from './navigation-state';
import { devicePositionSource, SimulatedDrive } from './position-source';
import type { PositionSource } from './position-source';
import { VehicleMotion } from './vehicle-motion';

type RequestRoute = (request: RouteRequest) => Promise<RoutePlan>;

/**
 * Runs one drive at a time, outside React, so that components redraw only for the parts of the
 * state they select. Positions stay in this browser, except for the current one, which is sent
 * as the start point whenever a new route is needed.
 */
export class NavigationSession {
  readonly vehicle: VehicleMotion;
  private state: NavigationState | undefined;
  private drive: SimulatedDrive | undefined;
  private stopWatching: (() => void) | undefined;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly requestRoute: RequestRoute,
    isMotionReduced: () => boolean,
  ) {
    this.vehicle = new VehicleMotion(isMotionReduced);
  }

  readonly getState = () => this.state;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  start(route: RoutePlan): void {
    this.begin(route, devicePositionSource);
  }

  /** Goes on with a trip along a new route that covers only its remaining stops. */
  resume(route: RoutePlan, { arriveBy, passedStops }: ActiveTrip): void {
    this.begin(route, devicePositionSource, { arriveBy, passedStops });
  }

  simulate(route: RoutePlan): void {
    this.drive = new SimulatedDrive(route);
    this.begin(route, this.drive);
  }

  takeWrongTurn(): void {
    this.drive?.takeWrongTurn();
  }

  continueTrip(): void {
    this.dispatch({ type: 'continued' });
  }

  skipStop(): void {
    this.dispatch({ type: 'skipped' });
  }

  end(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.drive = undefined;
    this.vehicle.stop();
    this.dispatch({ type: 'ended' });
  }

  private begin(
    route: RoutePlan,
    source: PositionSource,
    resumed?: Pick<ActiveTrip, 'arriveBy' | 'passedStops'>,
  ): void {
    this.vehicle.reset(route);
    this.dispatch({
      type: 'started',
      route,
      at: Date.now(),
      isSimulated: this.drive !== undefined,
      resumed,
    });
    this.stopWatching = source.subscribe({
      onFix: (fix) => {
        this.dispatch({ type: 'positioned', fix, at: Date.now() });
      },
      onFailure: (failure) => {
        this.dispatch({ type: failure === 'denied' ? 'denied' : 'signalLost' });
      },
    });
  }

  private dispatch(action: NavigationAction): void {
    const previous = this.state;
    const next = navigationReducer(previous, action);
    if (next === previous) return;
    this.state = next;

    if (next) {
      if (next.route !== previous?.route) this.drive?.follow(next.route);
      this.drive?.setWaiting(next.status !== 'driving');
      if (next.fix !== previous?.fix) this.vehicle.follow(next);
      if (next.pending && next.pending !== previous?.pending) this.reroute(next);
    }
    for (const listener of this.listeners) listener();
  }

  private reroute({ pending, fix, route, stopIndex, isSimulated }: NavigationState): void {
    // An answer is ignored once the request behind it is no longer the current one.
    const settle = (action: NavigationAction) => {
      if (this.state?.pending === pending) this.dispatch(action);
    };
    this.requestRoute({
      origin: {
        source: isSimulated ? 'manual' : 'device',
        location: fix?.location ?? route.origin.location,
      },
      stops: route.stops.slice(stopIndex).map(({ place, category, durationMinutes }) => ({
        placeId: place.placeId,
        category,
        durationMinutes,
      })),
      mode: route.mode,
      // The deadline is compared here instead of on the server, where a late trip would cost
      // several extra route requests on every refresh.
    }).then(
      (received) => {
        settle({ type: 'rerouted', route: received, at: Date.now() });
      },
      () => {
        settle({ type: 'rerouteFailed', at: Date.now() });
      },
    );
  }
}
