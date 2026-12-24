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
import { bestAlternatives, removalCandidates, slackSeconds } from '../domain/deadline';
import { buildSchedule } from '../domain/schedule';

const NO_ROUTE: Record<TravelMode, string> = {
  drive: 'No driving route connects these places.',
  walk: 'No walking route connects these places.',
  transit: 'No bus route connects these places right now.',
};

type Trip = Pick<RoutePlan, 'origin' | 'stops' | 'mode'>;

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

    return this.planBetween({ origin, stops, mode: request.mode }, request.arriveBy);
  }

  /** Plans between places already returned by the provider, without looking them up again. */
  async planBetween(trip: Trip, arriveBy?: string): Promise<RoutePlan> {
    const plan = await this.schedule(trip);
    if (!arriveBy) return plan;
    return { ...plan, deadline: await this.checkDeadline(plan, arriveBy) };
  }

  private async checkDeadline(plan: RoutePlan, at: string): Promise<DeadlineCheck> {
    const slack = slackSeconds(arrivalOf(plan), at);
    if (slack >= 0) return { at, slackSeconds: slack, alternatives: [] };

    const candidates = removalCandidates(plan.stops);
    // Each bus route takes one request per leg, so only the most promising change is calculated.
    if (plan.mode === 'transit') candidates.splice(1);
    const options = await Promise.all(
      candidates.map(async (removeStops) => {
        try {
          const stops = plan.stops.filter((_stop, index) => !removeStops.includes(index));
          const arriveAt = arrivalOf(await this.schedule({ ...plan, stops }));
          return [{ removeStops, arriveAt, slackSeconds: slackSeconds(arriveAt, at) }];
        } catch (error) {
          // The trip itself is planned, so a suggestion that cannot be calculated is left out.
          if (error instanceof AppError) return [];
          throw error;
        }
      }),
    );
    const sooner = options.flat().filter((option) => option.slackSeconds > slack);
    return { at, slackSeconds: slack, alternatives: bestAlternatives(sooner) };
  }

  private async schedule({ origin, stops, mode }: Trip): Promise<RoutePlan> {
    const departAt = this.now();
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
