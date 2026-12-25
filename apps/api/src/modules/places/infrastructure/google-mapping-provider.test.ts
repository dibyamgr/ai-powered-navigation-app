import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GoogleMappingProvider } from './google-mapping-provider';
import { decodePolyline } from './polyline';

const fetchMock = vi.fn<typeof fetch>();
const maps = new GoogleMappingProvider('test-key', fetchMock);
const reply = (body: unknown, status = 200) => Response.json(body, { status });
const sentBody = (call = 0) => {
  const body = fetchMock.mock.calls[call]?.[1]?.body;
  return typeof body === 'string' ? (JSON.parse(body) as unknown) : undefined;
};

const place = {
  id: 'abc',
  displayName: { text: 'Example', languageCode: 'en' },
  formattedAddress: '1 Example Road',
  location: { latitude: 47.5, longitude: -52.7 },
};
const drive = { mode: 'drive', departAt: new Date('2026-12-22T14:00:00Z') } as const;
const points = [
  { lat: 1, lng: 1 },
  { lat: 2, lng: 2 },
  { lat: 3, lng: 3 },
];
// Reference value from Google's polyline algorithm documentation.
const ENCODED = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

beforeEach(() => {
  fetchMock.mockReset();
});

describe('places', () => {
  it('maps search results, keeps missing attributes unknown and drops closed businesses', async () => {
    fetchMock.mockResolvedValue(
      reply({
        places: [
          { ...place, currentOpeningHours: { openNow: false } },
          { ...place, id: 'gone', businessStatus: 'CLOSED_PERMANENTLY' },
        ],
      }),
    );
    const results = await maps.searchPlaces('example', { lat: 47, lng: -52 });
    expect(results).toEqual([
      {
        placeId: 'abc',
        name: 'Example',
        address: '1 Example Road',
        location: { lat: 47.5, lng: -52.7 },
        openNow: 'no',
        accessibleParking: 'unknown',
        source: 'google',
      },
    ]);
    expect(sentBody()).toMatchObject({
      textQuery: 'example',
      locationBias: { circle: { center: { latitude: 47, longitude: -52 } } },
    });
  });

  it('treats an empty reply as no results and an unknown ID as missing', async () => {
    fetchMock.mockResolvedValueOnce(reply({})).mockResolvedValueOnce(reply({}, 404));
    expect(await maps.searchPlaces('nothing')).toEqual([]);
    expect(await maps.findPlace('../other?x=1')).toBeUndefined();
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://places.googleapis.com/v1/places/..%2Fother%3Fx%3D1',
    );
  });
});

describe('addresses', () => {
  const location = { lat: 47.5, lng: -52.7 };
  const closest = {
    places: [
      {
        id: 'near',
        displayName: { text: 'The Rooms' },
        formattedAddress: '9 Bonaventure Ave',
        location: { latitude: 47.5, longitude: -52.7 },
      },
    ],
  };

  it('returns the street address at a point', async () => {
    fetchMock.mockResolvedValue(
      reply({
        status: 'OK',
        results: [
          {
            place_id: 'home',
            formatted_address: "12 Example St, St. John's, NL",
            geometry: { location },
          },
        ],
      }),
    );
    expect(await maps.findAddress(location)).toMatchObject({
      isExact: true,
      place: { placeId: 'home', name: '12 Example St', openNow: 'unknown' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the key may not use the Geocoding API', { status: 'REQUEST_DENIED', results: [] }],
    ['the point has no address', { status: 'ZERO_RESULTS', results: [] }],
  ])('names the closest place when %s', async (_case, answer) => {
    fetchMock.mockResolvedValueOnce(reply(answer)).mockResolvedValueOnce(reply(closest));
    expect(await maps.findAddress(location)).toMatchObject({
      isExact: false,
      place: { name: 'The Rooms' },
    });
    fetchMock.mockResolvedValueOnce(reply(answer)).mockResolvedValueOnce(reply({}));
    expect(await maps.findAddress(location)).toBeUndefined();
  });
});

describe('routes', () => {
  it('sends stops in order and converts the reply', async () => {
    fetchMock.mockResolvedValue(
      reply({
        routes: [
          {
            legs: [
              {
                distanceMeters: 1500,
                duration: '165s',
                steps: [
                  { distanceMeters: 400, navigationInstruction: { instructions: 'Head north' } },
                  { distanceMeters: 100 },
                  {
                    distanceMeters: 1000,
                    navigationInstruction: {
                      maneuver: 'TURN_RIGHT',
                      instructions: 'Turn right onto Example St\nDestination will be on the left',
                    },
                  },
                ],
              },
              {},
            ],
            polyline: { encodedPolyline: ENCODED },
          },
        ],
      }),
    );
    const route = await maps.computeRoute(points, drive);
    expect(route?.legs).toEqual([
      {
        distanceMeters: 1500,
        travelSeconds: 165,
        maneuvers: [
          { direction: 'straight', text: 'Head north', metersIntoLeg: 0 },
          { direction: 'right', text: 'Turn right onto Example St', metersIntoLeg: 500 },
        ],
      },
      { distanceMeters: 0, travelSeconds: 0, maneuvers: [] },
    ]);
    expect(route?.path[0]).toEqual({ lat: 38.5, lng: -120.2 });
    expect(sentBody()).toMatchObject({
      origin: { location: { latLng: { latitude: 1 } } },
      intermediates: [{ location: { latLng: { latitude: 2 } } }],
      destination: { location: { latLng: { latitude: 3 } } },
      polylineQuality: 'HIGH_QUALITY',
    });
  });

  it('asks for the traffic of a later departure by car, but not of one that is now', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(reply({})));
    await maps.computeRoute(points, { mode: 'drive', departAt: new Date() });
    expect(sentBody()).not.toHaveProperty('departureTime');
    await maps.computeRoute(points, { mode: 'drive', departAt: new Date('2099-01-01T12:00:00Z') });
    expect(sentBody(1)).toMatchObject({ departureTime: '2099-01-01T12:00:00.000Z' });
  });

  it('asks for a walk without a traffic preference', async () => {
    fetchMock.mockResolvedValue(reply({}));
    await maps.computeRoute(points, { ...drive, mode: 'walk' });
    expect(sentBody()).toMatchObject({ travelMode: 'WALK' });
    expect(sentBody()).not.toHaveProperty('routingPreference');
  });

  it('arranges a bus leg along the clock, with the waiting that Google leaves out', async () => {
    const ride = (from: string, to: string, departureTime: string, arrivalTime: string) => ({
      distanceMeters: 2000,
      transitDetails: {
        stopDetails: {
          departureStop: { name: from },
          arrivalStop: { name: to },
          departureTime,
          arrivalTime,
        },
        headsign: 'Downtown',
        transitLine: { name: 'Crosstown', nameShort: '10' },
      },
    });
    fetchMock.mockResolvedValue(
      reply({
        routes: [
          {
            legs: [
              {
                distanceMeters: 4400,
                duration: '1500s',
                steps: [
                  { distanceMeters: 100, staticDuration: '80s' },
                  { distanceMeters: 200, staticDuration: '160s' },
                  ride('A', 'B', '2026-12-22T14:10:00Z', '2026-12-22T14:20:00Z'),
                  ride('B', 'C', '2026-12-22T14:22:00Z', '2026-12-22T14:30:00Z'),
                  { distanceMeters: 100, staticDuration: '90s' },
                ],
              },
            ],
            polyline: { encodedPolyline: ENCODED },
          },
        ],
      }),
    );
    const route = await maps.computeRoute(points.slice(0, 2), { ...drive, mode: 'transit' });
    const [leg] = route?.legs ?? [];
    expect(leg?.segments?.map(({ kind, seconds }) => [kind, seconds])).toEqual([
      ['walk', 240],
      ['wait', 360],
      ['ride', 600],
      ['wait', 120],
      ['ride', 480],
      ['walk', 90],
    ]);
    expect(leg?.segments?.[2]).toMatchObject({ line: '10', towards: 'Downtown', from: 'A' });
    // 14:00:00 to 14:31:30.
    expect(leg?.travelSeconds).toBe(1890);
    expect(sentBody()).toMatchObject({
      travelMode: 'TRANSIT',
      departureTime: '2026-12-22T14:00:00.000Z',
    });
  });

  it('reports a missing route separately from a malformed one', async () => {
    fetchMock.mockResolvedValueOnce(reply({}));
    expect(await maps.computeRoute(points, drive)).toBeUndefined();

    fetchMock.mockResolvedValueOnce(
      reply({ routes: [{ legs: [], polyline: { encodedPolyline: ENCODED } }] }),
    );
    await expect(maps.computeRoute(points, drive)).rejects.toThrow(/not responding/);
  });
});

describe('failures', () => {
  it('retries a server error once', async () => {
    fetchMock.mockResolvedValueOnce(reply({}, 500)).mockResolvedValueOnce(reply({ places: [] }));
    expect(await maps.searchPlaces('example')).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up after two attempts, and at once when the key is rejected', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(maps.searchPlaces('example')).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(reply({}, 403));
    await expect(maps.searchPlaces('example')).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

it('decodes the reference polyline and rejects a truncated one', () => {
  expect(decodePolyline(ENCODED)).toEqual([
    { lat: 38.5, lng: -120.2 },
    { lat: 40.7, lng: -120.95 },
    { lat: 43.252, lng: -126.453 },
  ]);
  expect(() => decodePolyline('_p~')).toThrow();
});
