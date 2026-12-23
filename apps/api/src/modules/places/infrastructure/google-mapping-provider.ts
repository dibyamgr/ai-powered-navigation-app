import { setTimeout as delay } from 'node:timers/promises';

import { z } from 'zod';

import { PlaceSchema } from '@app/contracts';
import type { Availability, LatLng, Place } from '@app/contracts';

import { MappingProviderError } from '../application/mapping-provider';
import type { ComputedRoute, MappingProvider } from '../application/mapping-provider';
import { decodePolyline } from './polyline';

const PLACES_URL = 'https://places.googleapis.com/v1/places';
const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const PLACE_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'businessStatus',
  'currentOpeningHours.openNow',
  'accessibilityOptions.wheelchairAccessibleParking',
];
const ROUTE_FIELDS = [
  'routes.legs.distanceMeters',
  'routes.legs.duration',
  'routes.polyline.encodedPolyline',
];
const MAX_RESULTS = 8;
const BIAS_RADIUS_METERS = 20_000;
/** Two attempts at place lookup and routing must fit within the client's 12 s limit. */
const ATTEMPT_TIMEOUT_MS = 2_500;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 200;

const GooglePlaceSchema = z.object({
  id: z.string(),
  displayName: z.object({ text: z.string() }),
  formattedAddress: z.string().default(''),
  location: z.object({ latitude: z.number(), longitude: z.number() }),
  businessStatus: z.string().optional(),
  currentOpeningHours: z.object({ openNow: z.boolean().optional() }).optional(),
  accessibilityOptions: z
    .object({ wheelchairAccessibleParking: z.boolean().optional() })
    .optional(),
});

/** Zero values are omitted from Google's JSON replies. */
const GoogleRoutesSchema = z.object({
  routes: z
    .array(
      z.object({
        legs: z.array(
          z.object({
            distanceMeters: z.number().default(0),
            duration: z
              .string()
              .regex(/^\d+(\.\d+)?s$/)
              .default('0s'),
          }),
        ),
        polyline: z.object({ encodedPolyline: z.string() }),
      }),
    )
    .default([]),
});

interface GoogleRequest {
  fields: string[];
  body?: object;
}

export class GoogleMappingProvider implements MappingProvider {
  readonly source = 'google';

  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async searchPlaces(query: string, near?: LatLng): Promise<Place[]> {
    const reply = await this.request(`${PLACES_URL}:searchText`, {
      fields: PLACE_FIELDS.map((field) => `places.${field}`),
      body: {
        textQuery: query,
        pageSize: MAX_RESULTS,
        ...(near && {
          locationBias: { circle: { center: toGoogle(near), radius: BIAS_RADIUS_METERS } },
        }),
      },
    });
    const { places } = parse(z.object({ places: z.array(GooglePlaceSchema).default([]) }), reply);
    return places.filter((place) => place.businessStatus !== 'CLOSED_PERMANENTLY').map(toPlace);
  }

  async findPlace(placeId: string): Promise<Place | undefined> {
    const reply = await this.request(`${PLACES_URL}/${encodeURIComponent(placeId)}`, {
      fields: PLACE_FIELDS,
    });
    return reply === undefined ? undefined : toPlace(parse(GooglePlaceSchema, reply));
  }

  async computeRoute(points: LatLng[]): Promise<ComputedRoute | undefined> {
    const waypoints = points.map((point) => ({ location: { latLng: toGoogle(point) } }));
    const reply = await this.request(ROUTES_URL, {
      fields: ROUTE_FIELDS,
      body: {
        origin: waypoints[0],
        intermediates: waypoints.slice(1, -1),
        destination: waypoints.at(-1),
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
        // The default outline cuts corners, which would look like leaving the route.
        polylineQuality: 'HIGH_QUALITY',
      },
    });
    const [route] = parse(GoogleRoutesSchema, reply).routes;
    if (!route) return undefined;
    if (route.legs.length !== points.length - 1) {
      throw new MappingProviderError('Route reply has an unexpected number of legs');
    }
    return {
      legs: route.legs.map((leg) => ({
        distanceMeters: Math.round(leg.distanceMeters),
        travelSeconds: Math.round(Number.parseFloat(leg.duration)),
      })),
      path: decodePath(route.polyline.encodedPolyline),
    };
  }

  /** Resolves to undefined when Google does not recognise the requested place. */
  private async request(url: string, { fields, body }: GoogleRequest): Promise<unknown> {
    let failure = 'no reply';
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (attempt > 1) await delay(RETRY_DELAY_MS);
      try {
        const response = await this.fetchFn(url, {
          method: body ? 'POST' : 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': this.apiKey,
            'X-Goog-FieldMask': fields.join(','),
          },
          signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
          ...(body && { body: JSON.stringify(body) }),
        });
        if (response.ok) return await response.json();
        // An unknown or malformed place ID; searches and routes have no such case.
        if (!body && (response.status === 404 || response.status === 400)) return undefined;
        failure = `status ${response.status}`;
        // Other client errors, such as a rejected key, will not succeed on a retry.
        if (response.status < 500) break;
      } catch (error) {
        failure = error instanceof Error ? error.name : 'unknown error';
      }
    }
    throw new MappingProviderError(`Google Maps request failed: ${failure}`);
  }
}

const toGoogle = ({ lat, lng }: LatLng) => ({ latitude: lat, longitude: lng });

const toAvailability = (value: boolean | undefined): Availability =>
  value === undefined ? 'unknown' : value ? 'yes' : 'no';

function toPlace(place: z.infer<typeof GooglePlaceSchema>): Place {
  return parse(PlaceSchema, {
    placeId: place.id,
    name: place.displayName.text,
    address: place.formattedAddress,
    location: { lat: place.location.latitude, lng: place.location.longitude },
    openNow: toAvailability(place.currentOpeningHours?.openNow),
    accessibleParking: toAvailability(place.accessibilityOptions?.wheelchairAccessibleParking),
    source: 'google',
  });
}

function parse<T extends z.ZodType>(schema: T, reply: unknown): z.output<T> {
  const result = schema.safeParse(reply);
  if (!result.success) throw new MappingProviderError('Google Maps reply has an unexpected shape');
  return result.data;
}

function decodePath(encoded: string): LatLng[] {
  try {
    return decodePolyline(encoded);
  } catch {
    throw new MappingProviderError('Route reply has an unreadable path');
  }
}
