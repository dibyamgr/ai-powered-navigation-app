import { describe, expect, it } from 'vitest';

import type { LatLng, RoutePlan } from '@app/contracts';

import { move } from '../../lib/geo';
import { estimate, navigationReducer } from './navigation-state';
import type { NavigationAction, NavigationState } from './navigation-state';

const START: LatLng = { lat: 47.56, lng: -52.72 };
const NORTH = 0;
const EAST = Math.PI / 2;
const T0 = Date.parse('2026-12-22T12:00:00Z');

/** Drives 2 km north to each stop in turn, at 10 m/s. */
const routeThrough = (from: LatLng, ...names: string[]): RoutePlan => {
  const points = [from, ...names.map((_, index) => move(from, NORTH, 2000 * (index + 1)))];
  return {
    source: 'fake',
    mode: 'drive',
    origin: { location: from },
    stops: names.map((name, index) => ({
      category: 'other',
      durationMinutes: index === names.length - 1 ? 0 : 10,
      place: {
        placeId: name,
        name,
        address: '',
        location: points[index + 1] ?? from,
        openNow: 'unknown',
        accessibleParking: 'unknown',
        source: 'fake',
      },
    })),
    legs: names.map(() => ({ distanceMeters: 2000, travelSeconds: 200, arriveAt: '' })),
    path: points,
    departAt: '',
    departure: 'now',
    distanceMeters: 2000 * names.length,
    travelSeconds: 200 * names.length,
    totalSeconds: 0,
  };
};

const at = (north: number, east = 0) => move(move(START, NORTH, north), EAST, east);

/** Applies one action per second. */
function run(actions: NavigationAction[], from?: NavigationState): NavigationState {
  const state = actions.reduce(navigationReducer, from);
  if (!state) throw new Error('Navigation ended');
  return state;
}
const fix = (location: LatLng, second: number, accuracyMeters = 5): NavigationAction => ({
  type: 'positioned',
  fix: { location, accuracyMeters },
  at: T0 + second * 1000,
});
const begin = (...names: string[]): NavigationAction => ({
  type: 'started',
  route: routeThrough(START, ...names),
  at: T0,
  isSimulated: false,
});

describe('a trip by bus', () => {
  const ride = {
    kind: 'ride' as const,
    seconds: 300,
    distanceMeters: 1600,
    line: '10',
    towards: 'Downtown',
    from: 'First Street',
    to: 'Second Street',
    departAt: new Date(T0 + 300_000).toISOString(),
    arriveAt: new Date(T0 + 600_000).toISOString(),
  };
  const walk = { kind: 'walk' as const, seconds: 150, distanceMeters: 200 };
  const byBus = (): NavigationAction => {
    const route = routeThrough(START, 'A');
    const arriveAt = new Date(T0 + 750_000).toISOString();
    const segments = [walk, { kind: 'wait' as const, seconds: 150 }, ride, walk];
    return {
      type: 'started',
      at: T0,
      isSimulated: false,
      route: {
        ...route,
        mode: 'transit',
        legs: [{ distanceMeters: 2000, travelSeconds: 750, arriveAt, segments }],
      },
    };
  };

  it('says which bus to catch, when to ride and when to walk again', () => {
    const stepAt = (meters: number) => {
      const { transitStep } = estimate(run([byBus(), fix(at(meters), 10)]));
      return [transitStep?.kind, transitStep?.ride?.line];
    };
    expect([stepAt(50), stepAt(1000), stepAt(1900)]).toEqual([
      ['walk', '10'],
      ['ride', '10'],
      ['walk', undefined],
    ]);
  });

  it('keeps to the timetable instead of arriving before the bus does', () => {
    const { stops } = estimate(run([byBus(), fix(at(1500), 60)]));
    expect(stops[0]?.secondsAway).toBe(690);
  });

  it('plans again after leaving the route on foot, but not on board', () => {
    const leave = (meters: number) =>
      run([byBus(), fix(at(meters), 1), ...[20, 21, 22].map((s) => fix(at(meters, 400), s))]);
    expect(leave(50).pending?.reason).toBe('offRoute');
    expect(leave(1000).pending).toBeUndefined();
  });
});

describe('progress', () => {
  it('estimates the remaining drive and later arrivals, including visits', () => {
    const { legProgress, metersToStop, stops } = estimate(run([begin('A', 'B'), fix(at(500), 50)]));
    expect(legProgress).toBeCloseTo(0.25, 2);
    expect(metersToStop).toBeCloseTo(1500, -1);
    expect(stops.map(({ secondsAway }) => Math.round(secondsAway))).toEqual([150, 950]);
    expect(Date.parse(stops[0]?.arriveAt ?? '')).toBeCloseTo(T0 + 200_000, -3);
  });

  it('gives the next instruction with its distance, until the last one is passed', () => {
    const route = routeThrough(START, 'A');
    const [leg] = route.legs;
    if (!leg) throw new Error('Missing leg');
    leg.maneuvers = [
      { direction: 'straight', text: 'Head north', metersIntoLeg: 0 },
      { direction: 'right', text: 'Turn right', metersIntoLeg: 800 },
    ];
    const started: NavigationAction = { type: 'started', route, at: T0, isSimulated: false };
    const { nextManeuver } = estimate(run([started, fix(at(500), 50)]));
    expect(nextManeuver?.text).toBe('Turn right');
    expect(nextManeuver?.metersAway).toBeCloseTo(300, -1);
    expect(estimate(run([started, fix(at(900), 90)])).nextManeuver).toBeUndefined();
  });

  it('ignores a fix too inaccurate to place on a street', () => {
    const state = run([begin('A'), fix(at(500), 1), fix(at(500, 900), 2, 400)]);
    expect(state).toMatchObject({ isSignalWeak: true, offRouteFixes: 0 });
    expect(state.progress).toBeCloseTo(500, 0);
  });

  it('does not confuse the way back from a stop with the way there', () => {
    const route = routeThrough(START, 'A', 'B');
    const outAndBack = {
      ...route,
      path: [START, at(2000), START],
      stops: route.stops.map((stop, index) =>
        index === 0 ? stop : { ...stop, place: { ...stop.place, location: START } },
      ),
    };
    const state = run([
      { type: 'started', route: outAndBack, at: T0, isSimulated: false },
      fix(at(700), 1),
    ]);
    expect(state.progress).toBeCloseTo(700, 0);
    expect(state.stopIndex).toBe(0);
  });
});

describe('an arrival deadline', () => {
  const route = {
    ...routeThrough(START, 'A', 'B'),
    deadline: {
      at: new Date(T0 + 1_100_000).toISOString(),
      slackSeconds: 100,
      alternatives: [],
    },
  };
  const started: NavigationAction = { type: 'started', route, at: T0, isSimulated: false };

  it('turns late when the drive falls behind', () => {
    expect(estimate(run([started])).slackSeconds).toBe(100);
    expect(estimate(run([started, fix(START, 250)])).slackSeconds).toBe(-150);
  });

  it('survives a new route', () => {
    const rerouted: NavigationAction = {
      type: 'rerouted',
      route: routeThrough(START, 'A', 'B'),
      at: T0,
    };
    expect(estimate(run([started, rerouted])).slackSeconds).toBe(100);
  });
});

describe('leaving the route', () => {
  const offRoute = [fix(at(600, 200), 11), fix(at(650, 220), 12), fix(at(700, 240), 13)];

  it('needs three fixes in a row outside the corridor', () => {
    const twice = run([begin('A'), fix(at(500), 10), ...offRoute.slice(0, 2)]);
    expect(twice.pending).toBeUndefined();
    expect(run([fix(at(700), 13)], twice)).toMatchObject({ offRouteFixes: 0, pending: undefined });
    expect(run(offRoute.slice(2), twice).pending).toEqual({ reason: 'offRoute' });
  });

  it('widens the corridor when the fix is less accurate', () => {
    const drift = (accuracy: number) =>
      run([begin('A'), ...[1, 2, 3].map((second) => fix(at(500, 80), second, accuracy))]);
    expect(drift(5).pending).toEqual({ reason: 'offRoute' });
    expect(drift(40).pending).toBeUndefined();
  });

  it('continues on the new route and keeps the trip numbering', () => {
    const state = run([
      begin('A', 'B', 'C'),
      { type: 'skipped' },
      { type: 'rerouted', route: routeThrough(at(700, 240), 'B', 'C'), at: T0 + 14_000 },
    ]);
    expect(state).toMatchObject({ pending: undefined, stopIndex: 0, progress: 0 });
    expect(estimate(state).stops.map(({ tripIndex }) => tripIndex)).toEqual([1, 2]);
  });

  it('retries a failed request only after a pause', () => {
    const failed = run([
      begin('A'),
      ...offRoute,
      { type: 'rerouteFailed', at: T0 + 14_000 },
      fix(at(750, 260), 20),
    ]);
    expect(failed).toMatchObject({ pending: undefined, failedReason: 'offRoute' });
    expect(run([fix(at(800, 280), 30)], failed).pending).toEqual({ reason: 'offRoute' });
  });
});

describe('stops', () => {
  const visiting = () => run([begin('A', 'B'), fix(at(1960), 100)]);

  it('pauses route checks during a visit and resumes on departure', () => {
    const parked = run(
      [1, 2, 3, 4].map((n) => fix(at(2000, 150), 100 + n)),
      visiting(),
    );
    expect(parked).toMatchObject({ status: 'visiting', pending: undefined });
    expect(run([{ type: 'continued' }], parked)).toMatchObject({
      status: 'driving',
      stopIndex: 1,
      pending: { reason: 'departed' },
    });
  });

  it('notices a departure that was not confirmed', () => {
    expect(run([fix(at(2350), 200)], visiting())).toMatchObject({
      status: 'driving',
      pending: { reason: 'departed' },
    });
  });

  it('counts down the visit when estimating later arrivals', () => {
    const state = run([fix(at(1960), 400)], visiting());
    expect(estimate(state).stops[1]?.secondsAway).toBe(300 + 200);
  });

  it('ends at the destination, which cannot be skipped', () => {
    const last = run([begin('A'), { type: 'skipped' }]);
    expect(last.pending).toBeUndefined();
    expect(run([fix(at(1990), 200)], last).status).toBe('arrived');
  });

  it('discards a new route that arrives after reaching the stop', () => {
    const state = run(
      [{ type: 'rerouted', route: routeThrough(START, 'X'), at: T0 + 101_000 }],
      visiting(),
    );
    expect(state.route.stops[0]?.place.name).toBe('A');
  });
});

it('renews arrival times every five minutes', () => {
  const state = run([begin('A'), fix(at(500), 299)]);
  expect(state.pending).toBeUndefined();
  expect(run([fix(at(510), 301)], state).pending).toEqual({ reason: 'refresh' });
});
