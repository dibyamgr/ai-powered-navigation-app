import type { Address, LatLng, Place, TransitSegment } from '@app/contracts';

import type {
  ComputedLeg,
  ComputedRoute,
  MappingProvider,
  TravelOptions,
} from '../application/mapping-provider';
import { SAMPLE_PLACES } from './sample-places';
import type { SamplePlace } from './sample-places';

const EARTH_RADIUS_METERS = 6_371_000;
/** Roads are longer than a straight line; 1.3 is a common urban approximation. */
const DETOUR_FACTOR = 1.3;
const METERS_PER_SECOND = { drive: 40 / 3.6, walk: 1.3, bus: 25 / 3.6 };
/** Share of a bus leg walked at each end. */
const WALKED_SHARE = 0.1;
const BUS_WAIT_SECONDS = 240;

/** Everyday phrasing such as "gas station", which a real provider understands by itself. */
const GENERIC_WORDS = new Set(['a', 'the', 'nearest', 'shop', 'station', 'stop', 'store']);
const SYNONYMS: Record<string, string> = {
  cafe: 'coffee',
  gas: 'fuel',
  groceries: 'grocery',
  petrol: 'fuel',
  restaurant: 'food',
};

const toPlace = ({ category: _category, ...place }: SamplePlace): Place => place;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function straightLineMeters(a: LatLng, b: LatLng): number {
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** One letter added or missing in a longer word, which a real provider would correct. */
function isTypo(word: string, known: string): boolean {
  const [short, long] = word.length < known.length ? [word, known] : [known, word];
  if (short.length < 5 || long.length !== short.length + 1) return false;
  return Array.from(
    { length: long.length },
    (_, index) => long.slice(0, index) + long.slice(index + 1),
  ).includes(short);
}

const between = (a: LatLng, b: LatLng, share: number): LatLng => ({
  lat: a.lat + (b.lat - a.lat) * share,
  lng: a.lng + (b.lng - a.lng) * share,
});

/** Walk, wait, ride and walk, with an invented bus. */
function busLeg(distanceMeters: number, departAt: Date): ComputedLeg {
  const walkMeters = Math.round(distanceMeters * WALKED_SHARE);
  const rideMeters = distanceMeters - 2 * walkMeters;
  const walk = {
    kind: 'walk' as const,
    seconds: Math.round(walkMeters / METERS_PER_SECOND.walk),
    distanceMeters: walkMeters,
  };
  const seconds = Math.round(rideMeters / METERS_PER_SECOND.bus);
  const leavesAt = departAt.getTime() + (walk.seconds + BUS_WAIT_SECONDS) * 1000;
  const segments: TransitSegment[] = [
    walk,
    { kind: 'wait', seconds: BUS_WAIT_SECONDS },
    {
      kind: 'ride',
      seconds,
      distanceMeters: rideMeters,
      line: 'S1',
      towards: 'Sample Terminal',
      from: 'First sample stop',
      to: 'Second sample stop',
      departAt: new Date(leavesAt).toISOString(),
      arriveAt: new Date(leavesAt + seconds * 1000).toISOString(),
    },
    walk,
  ];
  const travelSeconds = segments.reduce((total, segment) => total + segment.seconds, 0);
  return { distanceMeters, travelSeconds, segments };
}

const ADDRESS_ID = /^fake:address:(-?[\d.]+),(-?[\d.]+)$/;

/** An invented address whose ID holds the point, so that it can be found again. */
const addressAt = ({ lat, lng }: LatLng): Place => ({
  placeId: `fake:address:${lat.toFixed(5)},${lng.toFixed(5)}`,
  name: `${(Math.round(Math.abs(lat + lng) * 10_000) % 98) + 1} Sample Street`,
  address: 'Sample address, St. John’s',
  location: { lat, lng },
  openNow: 'unknown',
  accessibleParking: 'unknown',
  source: 'fake',
});

/** Deterministic offline provider. Routes are straight lines with estimated times. */
export class FakeMappingProvider implements MappingProvider {
  readonly source = 'fake';

  constructor(private readonly places: SamplePlace[] = SAMPLE_PLACES) {}

  searchPlaces(query: string, near?: LatLng): Promise<Place[]> {
    const words = query
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word !== '' && !GENERIC_WORDS.has(word))
      .map((word) => SYNONYMS[word] ?? word);
    const matches = this.places.filter((place) => {
      const text = `${place.name} ${place.category}`.toLowerCase();
      return words.every(
        (word) => text.includes(word) || text.split(' ').some((known) => isTypo(word, known)),
      );
    });
    if (near) {
      matches.sort(
        (a, b) => straightLineMeters(near, a.location) - straightLineMeters(near, b.location),
      );
    }
    return Promise.resolve(matches.map(toPlace));
  }

  findPlace(placeId: string): Promise<Place | undefined> {
    const [, lat, lng] = ADDRESS_ID.exec(placeId) ?? [];
    if (lat && lng) return Promise.resolve(addressAt({ lat: Number(lat), lng: Number(lng) }));
    const found = this.places.find((place) => place.placeId === placeId);
    return Promise.resolve(found && toPlace(found));
  }

  findAddress(location: LatLng): Promise<Address> {
    return Promise.resolve({ place: addressAt(location), isExact: true });
  }

  computeRoute(points: LatLng[], { mode, departAt }: TravelOptions): Promise<ComputedRoute> {
    const legs = points.slice(1).map((point, index) => {
      const previous = points[index] ?? point;
      const distanceMeters = Math.round(straightLineMeters(previous, point) * DETOUR_FACTOR);
      if (mode === 'transit') return busLeg(distanceMeters, departAt);
      return {
        distanceMeters,
        travelSeconds: Math.round(distanceMeters / METERS_PER_SECOND[mode]),
      };
    });
    const [from, to] = points;
    if (mode === 'transit' && from && to) {
      const joins = [WALKED_SHARE, 1 - WALKED_SHARE].map((share) => between(from, to, share));
      return Promise.resolve({ legs, path: [from, ...joins, to] });
    }
    return Promise.resolve({ legs, path: points });
  }
}
