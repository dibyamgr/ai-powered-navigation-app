import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GoogleMappingProvider } from './google-mapping-provider';
import { decodePolyline } from './polyline';

const fetchMock = vi.fn<typeof fetch>();
const maps = new GoogleMappingProvider('test-key', fetchMock);
const reply = (body: unknown, status = 200) => Response.json(body, { status });
const sentBody = () => {
  const body = fetchMock.mock.calls[0]?.[1]?.body;
  return typeof body === 'string' ? (JSON.parse(body) as unknown) : undefined;
};

const place = {
  id: 'abc',
  displayName: { text: 'Example', languageCode: 'en' },
  formattedAddress: '1 Example Road',
  location: { latitude: 47.5, longitude: -52.7 },
};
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
    const route = await maps.computeRoute(points);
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

  it('reports a missing route separately from a malformed one', async () => {
    fetchMock.mockResolvedValueOnce(reply({}));
    expect(await maps.computeRoute(points)).toBeUndefined();

    fetchMock.mockResolvedValueOnce(
      reply({ routes: [{ legs: [], polyline: { encodedPolyline: ENCODED } }] }),
    );
    await expect(maps.computeRoute(points)).rejects.toThrow(/not responding/);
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
