import { setTimeout as delay } from 'node:timers/promises';

import { z } from 'zod';

import { LatLngSchema, PlaceSchema } from '@app/contracts';
import type { Address, Availability, LatLng, Maneuver, Place, TravelMode } from '@app/contracts';

import { MappingProviderError } from '../application/mapping-provider';
import type {
  ComputedRoute,
  MappingProvider,
  TravelOptions,
} from '../application/mapping-provider';
import { GoogleTransitStepSchema, toSegments } from './google-transit';
import { decodePolyline } from './polyline';

const PLACES_URL = 'https://places.googleapis.com/v1/places';
const GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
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
  'routes.legs.steps.distanceMeters',
  'routes.legs.steps.navigationInstruction',
  'routes.polyline.encodedPolyline',
];
const TRANSIT_FIELDS = ['routes.legs.steps.staticDuration', 'routes.legs.steps.transitDetails'];
const TRAVEL_MODES: Record<TravelMode, string> = {
  drive: 'DRIVE',
  walk: 'WALK',
  transit: 'TRANSIT',
};
const MAX_RESULTS = 8;
const NEARBY_RADIUS_METERS = 250;
const BIAS_RADIUS_METERS = 20_000;
/** Two attempts at place lookup and routing must fit within the client's 12 s limit. */
const ATTEMPT_TIMEOUT_MS = 2_500;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 200;
const LEAVING_NOW_MS = 60_000;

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

const PlacesReplySchema = z.object({ places: z.array(GooglePlaceSchema).default([]) });

const GoogleStepsSchema = z
  .array(
    GoogleTransitStepSchema.extend({
      navigationInstruction: z
        .object({ maneuver: z.string().default(''), instructions: z.string().default('') })
        .optional(),
    }),
  )
  .default([]);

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
            steps: GoogleStepsSchema,
          }),
        ),
        polyline: z.object({ encodedPolyline: z.string() }),
      }),
    )
    .default([]),
});

const GeocodeSchema = z.object({
  status: z.string(),
  results: z
    .array(
      z.object({
        place_id: z.string(),
        formatted_address: z.string(),
        geometry: z.object({ location: LatLngSchema }),
      }),
    )
    .default([]),
});

interface GoogleRequest {
  fields?: string[];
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
    const { places } = parse(PlacesReplySchema, reply);
    return places.filter((place) => place.businessStatus !== 'CLOSED_PERMANENTLY').map(toPlace);
  }

  async findPlace(placeId: string): Promise<Place | undefined> {
    const reply = await this.request(`${PLACES_URL}/${encodeURIComponent(placeId)}`, {
      fields: PLACE_FIELDS,
    });
    return reply === undefined ? undefined : toPlace(parse(GooglePlaceSchema, reply));
  }

  async findAddress(location: LatLng): Promise<Address | undefined> {
    const exact = await this.geocode(location);
    if (exact) return { place: exact, isExact: true };
    const reply = await this.request(`${PLACES_URL}:searchNearby`, {
      fields: PLACE_FIELDS.map((field) => `places.${field}`),
      body: {
        maxResultCount: 1,
        rankPreference: 'DISTANCE',
        locationRestriction: {
          circle: { center: toGoogle(location), radius: NEARBY_RADIUS_METERS },
        },
      },
    });
    const [closest] = parse(PlacesReplySchema, reply).places;
    return closest && { place: toPlace(closest), isExact: false };
  }

  /**
   * Resolves to undefined for a point without a street address, and also while the Geocoding API
   * is not enabled for the key, which Google reports in the body of a successful reply.
   */
  private async geocode({ lat, lng }: LatLng): Promise<Place | undefined> {
    const query = new URLSearchParams({
      latlng: `${lat},${lng}`,
      result_type: 'street_address|premise|subpremise',
      key: this.apiKey,
    });
    const reply = await this.request(`${GEOCODE_URL}?${query.toString()}`, {});
    if (reply === undefined) return undefined;
    const [found] = parse(GeocodeSchema, reply).results;
    if (!found) return undefined;
    const address = found.formatted_address;
    return parse(PlaceSchema, {
      placeId: found.place_id,
      name: address.split(',')[0],
      address,
      location: found.geometry.location,
      source: 'google',
    });
  }

  async computeRoute(
    points: LatLng[],
    { mode, departAt }: TravelOptions,
  ): Promise<ComputedRoute | undefined> {
    const waypoints = points.map((point) => ({ location: { latLng: toGoogle(point) } }));
    const reply = await this.request(ROUTES_URL, {
      fields: mode === 'transit' ? [...ROUTE_FIELDS, ...TRANSIT_FIELDS] : ROUTE_FIELDS,
      body: {
        origin: waypoints[0],
        intermediates: waypoints.slice(1, -1),
        destination: waypoints.at(-1),
        travelMode: TRAVEL_MODES[mode],
        // Google rejects a traffic preference for the other modes.
        ...(mode === 'drive' && { routingPreference: 'TRAFFIC_AWARE' }),
        // Google rejects a departure by car that is not in the future.
        ...((mode === 'transit' ||
          (mode === 'drive' && departAt.getTime() > Date.now() + LEAVING_NOW_MS)) && {
          departureTime: departAt.toISOString(),
        }),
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
      legs: route.legs.map((leg) => {
        const segments = mode === 'transit' ? toSegments(leg.steps, departAt) : undefined;
        return {
          distanceMeters: Math.round(leg.distanceMeters),
          travelSeconds: segments
            ? segments.reduce((total, { seconds }) => total + seconds, 0)
            : Math.round(Number.parseFloat(leg.duration)),
          maneuvers: toManeuvers(leg.steps),
          ...(segments && { segments }),
        };
      }),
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
            ...(fields && { 'X-Goog-FieldMask': fields.join(',') }),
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

const DIRECTIONS: Record<string, Maneuver['direction']> = {
  TURN_LEFT: 'left',
  TURN_SHARP_LEFT: 'left',
  TURN_RIGHT: 'right',
  TURN_SHARP_RIGHT: 'right',
  TURN_SLIGHT_LEFT: 'slightLeft',
  RAMP_LEFT: 'slightLeft',
  FORK_LEFT: 'slightLeft',
  TURN_SLIGHT_RIGHT: 'slightRight',
  RAMP_RIGHT: 'slightRight',
  FORK_RIGHT: 'slightRight',
  UTURN_LEFT: 'uTurn',
  UTURN_RIGHT: 'uTurn',
  ROUNDABOUT_LEFT: 'roundabout',
  ROUNDABOUT_RIGHT: 'roundabout',
  MERGE: 'merge',
};
const MAX_INSTRUCTION_LENGTH = 300;

/** Each instruction applies where its step begins. */
function toManeuvers(steps: z.infer<typeof GoogleStepsSchema>): Maneuver[] {
  let metersIntoLeg = 0;
  return steps.flatMap(({ distanceMeters, navigationInstruction }) => {
    const startsAt = Math.round(metersIntoLeg);
    metersIntoLeg += distanceMeters;
    // Later lines hold remarks such as "Destination will be on the right".
    const text = navigationInstruction?.instructions.split('\n')[0]?.trim();
    if (!text) return [];
    return [
      {
        direction: DIRECTIONS[navigationInstruction?.maneuver ?? ''] ?? 'straight',
        text: text.slice(0, MAX_INSTRUCTION_LENGTH),
        metersIntoLeg: startsAt,
      },
    ];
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
