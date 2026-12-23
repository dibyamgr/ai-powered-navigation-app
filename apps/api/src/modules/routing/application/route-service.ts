import type { DeadlineCheck, Place, RouteOrigin, RoutePlan, RouteRequest } from '@app/contracts';

import { AppError } from '../../../platform/http/errors';
import type { MappingProvider } from '../../places/application/mapping-provider';
import { bestAlternatives, removalCandidates, slackSeconds } from '../domain/deadline';
import { buildSchedule } from '../domain/schedule';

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

    return this.planBetween(origin, stops, request.arriveBy);
  }

  /** Plans between places already returned by the provider, without looking them up again. */
  async planBetween(
    origin: RoutePlan['origin'],
    stops: RoutePlan['stops'],
    arriveBy?: string,
  ): Promise<RoutePlan> {
    const plan = await this.schedule(origin, stops);
    if (!arriveBy) return plan;
    return { ...plan, deadline: await this.checkDeadline(plan, arriveBy) };
  }

  private async checkDeadline(plan: RoutePlan, at: string): Promise<DeadlineCheck> {
    const slack = slackSeconds(arrivalOf(plan), at);
    if (slack >= 0) return { at, slackSeconds: slack, alternatives: [] };

    const options = await Promise.all(
      removalCandidates(plan.stops).map(async (removeStops) => {
        try {
          const stops = plan.stops.filter((_stop, index) => !removeStops.includes(index));
          const arriveAt = arrivalOf(await this.schedule(plan.origin, stops));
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

  private async schedule(
    origin: RoutePlan['origin'],
    stops: RoutePlan['stops'],
  ): Promise<RoutePlan> {
    const route = await this.maps.computeRoute([
      origin.location,
      ...stops.map((stop) => stop.place.location),
    ]);
    if (!route) {
      throw new AppError(422, 'ROUTE_NOT_FOUND', 'No driving route connects these places.');
    }

    const departAt = this.now();
    const legs = route.legs.map((leg, index) => ({
      ...leg,
      visitMinutes: stops[index]?.durationMinutes ?? 0,
    }));
    return {
      source: this.maps.source,
      origin,
      stops,
      path: route.path,
      departAt: departAt.toISOString(),
      ...buildSchedule(legs, departAt),
    };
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
