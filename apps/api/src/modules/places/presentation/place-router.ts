import { Router } from 'express';

import {
  AddressRequestSchema,
  PlaceLookupRequestSchema,
  PlaceSearchRequestSchema,
} from '@app/contracts';
import type { Place, PlaceSearchResult } from '@app/contracts';

import { AppError } from '../../../platform/http/errors';
import type { Authorize } from '../../sessions/presentation/authorize';
import type { MappingProvider } from '../application/mapping-provider';

/** Reads use POST so that queries, places and locations stay out of URLs and access logs. */
export function createPlaceRouter(maps: MappingProvider, authorize: Authorize): Router {
  const router = Router();
  router.post('/search', async (req, res) => {
    await authorize(req);
    const { query, near } = PlaceSearchRequestSchema.parse(req.body);
    const body: PlaceSearchResult = { places: await maps.searchPlaces(query, near) };
    res.json(body);
  });
  router.post('/lookup', async (req, res) => {
    await authorize(req);
    const { placeId } = PlaceLookupRequestSchema.parse(req.body);
    const place: Place | undefined = await maps.findPlace(placeId);
    if (!place) throw new AppError(404, 'PLACE_NOT_FOUND', 'No details were found for this place.');
    res.json(place);
  });
  router.post('/address', async (req, res) => {
    await authorize(req);
    const { location } = AddressRequestSchema.parse(req.body);
    const address = await maps.findAddress(location);
    if (!address) throw new AppError(404, 'PLACE_NOT_FOUND', 'No address was found here.');
    res.json(address);
  });
  return router;
}
