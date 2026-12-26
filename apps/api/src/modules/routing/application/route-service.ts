import type {
  DeadlineCheck,
  LatLng,
  Place,
  RouteOrigin,
  RoutePlan,
  RouteRequest,
  TravelMode,
} from '@app/contracts';

import { AppError } from '../../../platform/http/errors';
import type { ComputedRoute, MappingProvider } from '../../places/application/mapping-provider';
import {
  bestAlternatives,
  latestDeparture,
  removalCandidates,
  slackSeconds,
} from '../domain/deadline';
import { buildSchedule } from '../domain/schedule';

const NO_ROUTE: Record<TravelMode, string> = {
  drive: 'No driving route connects these places.',
  walk: 'No walking route connects these places.',
  transit: 'No bus route connects these places right now.',
};

/** Below this, waiting to leave is not worth another route request. */
const MIN_WAIT_MS = 5 * 60_000;
/** Traffic and buses differ through the day, so a later departure may need a correction. */
const MAX_DEPARTURE_ATTEMPTS = 3;

type Trip = Pick<RoutePlan, 'origin' | 'stops' | 'mode'>;
type Departure = RoutePlan['departure'];
export type Timing = Pick<RouteRequest, 'departAt' | 'arriveBy'>;

export class RouteService {
  constructor(
    private readonly maps: MappingProvider,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async plan(request: RouteRequest): Promise<RoutePlan> {
    const [origin, places] = await Promise.all([
      this.resolveOrigin(request.origin),
      Promise.all(request.stops.map((stop) => this.resolvePlace(stop.placeId))),
    ]);
    const stops = request.stops.map(({ category, durationMinutes }, index) => {
      const place = places[index];
      if (!place) throw new Error('Every stop resolves to a place');
      return { category, durationMinutes, place };
    });

    return this.planBetween({ origin, stops, mode: request.mode }, request);
  }

  /** Plans between places already returned by the provider, without looking them up again. */
  async planBetween(trip: Trip, { departAt, arriveBy }: Timing = {}): Promise<RoutePlan> {
    const now = this.now();
    const chosen = departAt ? new Date(departAt) : now;
    const plan =
      chosen > now
        ? await this.schedule(trip, chosen, 'chosen')
        : await this.schedule(trip, now, 'now');
    if (!arriveBy) return plan;
    const later = departAt ? undefined : await this.leaveLater(plan, arriveBy);
    return { ...plan, ...later, deadline: await this.checkDeadline(later ?? plan, arriveBy) };
  }

  /** Finds the same trip with less waiting at the destination, or nothing when it is time to go. */
  private async leaveLater(plan: RoutePlan, arriveBy: string): Promise<RoutePlan | undefined> {
    let candidate = plan;
    for (let attempt = 1; attempt <= MAX_DEPARTURE_ATTEMPTS; attempt++) {
      const departAt = latestDeparture(candidate.departAt, arrivalOf(candidate), arriveBy);
      if (departAt.getTime() - Date.parse(plan.departAt) < MIN_WAIT_MS) return undefined;
      try {
        candidate = await this.schedule(plan, departAt, 'calculated');
      } catch (error) {
        // Leaving now still works, for example when no bus runs later.
        if (error instanceof AppError) return undefined;
        throw error;
      }
      if (slackSeconds(arrivalOf(candidate), arriveBy) >= 0) return candidate;
    }
    return undefined;
  }

  private async checkDeadline(plan: RoutePlan, at: string): Promise<DeadlineCheck> {
    const slack = slackSeconds(arrivalOf(plan), at);
    if (slack >= 0) return { at, slackSeconds: slack, alternatives: [] };
    const earlier = latestDeparture(plan.departAt, arrivalOf(plan), at);

    const candidates = removalCandidates(plan.stops);
    // Each bus route takes one request per leg, so only the most promising change is calculated.
    if (plan.mode === 'transit') candidates.splice(1);
    const options = await Promise.all(
      candidates.map(async (removeStops) => {
        try {
          const stops = plan.stops.filter((_stop, index) => !removeStops.includes(index));
          const arriveAt = arrivalOf(
            await this.schedule({ ...plan, stops }, new Date(plan.departAt), plan.departure),
          );
          return [{ removeStops, arriveAt, slackSeconds: slackSeconds(arriveAt, at) }];
        } catch (error) {
          // The trip itself is planned, so a suggestion that cannot be calculated is left out.
          if (error instanceof AppError) return [];
          throw error;
        }
      }),
    );
    const sooner = options.flat().filter((option) => option.slackSeconds > slack);
    return {
      at,
      slackSeconds: slack,
      ...(earlier > this.now() && { leaveBy: earlier.toISOString() }),
      alternatives: bestAlternatives(sooner),
    };
  }

  private async schedule(
    { origin, stops, mode }: Trip,
    departAt: Date,
    departure: Departure,
  ): Promise<RoutePlan> {
    const points = [origin.location, ...stops.map((stop) => stop.place.location)];
    const route =
      mode === 'transit'
        ? await this.connectByBus(points, stops, departAt)
        : await this.maps.computeRoute(points, { mode, departAt });
    if (!route) throw new AppError(422, 'ROUTE_NOT_FOUND', NO_ROUTE[mode]);

    const legs = route.legs.map((leg, index) => ({
      ...leg,
      visitMinutes: stops[index]?.durationMinutes ?? 0,
    }));
    return {
      source: this.maps.source,
      mode,
      origin,
      stops,
      path: route.path,
      departAt: departAt.toISOString(),
      departure,
      ...buildSchedule(legs, departAt),
    };
  }

  /** Plans leg by leg, because the bus to catch depends on when the visit before it ends. */
  private async connectByBus(
    points: LatLng[],
    stops: RoutePlan['stops'],
    departAt: Date,
  ): Promise<ComputedRoute | undefined> {
    const joined: ComputedRoute = { legs: [], path: [] };
    let clock = departAt.getTime();
    for (const [index, { durationMinutes }] of stops.entries()) {
      const route = await this.maps.computeRoute(points.slice(index, index + 2), {
        mode: 'transit',
        departAt: new Date(clock),
      });
      const [leg] = route?.legs ?? [];
      if (!route || !leg) return undefined;
      joined.legs.push(leg);
      joined.path.push(...route.path);
      clock += (leg.travelSeconds + durationMinutes * 60) * 1000;
    }
    return joined;
  }

  async resolveOrigin(origin: RouteOrigin): Promise<RoutePlan['origin']> {
    if (origin.source !== 'place') return { location: origin.location };
    const place = await this.resolvePlace(origin.placeId);
    return { location: place.location, place };
  }

  async resolvePlace(placeId: string): Promise<Place> {
    const place = await this.maps.findPlace(placeId);
    if (!place) {
      throw new AppError(
        422,
        'PLACE_NOT_FOUND',
        'One of these places is no longer available. Remove it and search again.',
      );
    }
    return place;
  }
}

const arrivalOf = ({ legs, departAt }: RoutePlan): string => legs.at(-1)?.arriveAt ?? departAt;
