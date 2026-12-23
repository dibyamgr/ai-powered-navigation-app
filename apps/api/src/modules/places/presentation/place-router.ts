import { Router } from 'express';

import { PlaceSearchRequestSchema } from '@app/contracts';
import type { PlaceSearchResult } from '@app/contracts';

import type { Authorize } from '../../sessions/presentation/authorize';
import type { MappingProvider } from '../application/mapping-provider';

/** Search uses POST so that queries and locations stay out of URLs and access logs. */
export function createPlaceRouter(maps: MappingProvider, authorize: Authorize): Router {
  const router = Router();
  router.post('/search', async (req, res) => {
    await authorize(req);
    const { query, near } = PlaceSearchRequestSchema.parse(req.body);
    const body: PlaceSearchResult = { places: await maps.searchPlaces(query, near) };
    res.json(body);
  });
  return router;
}
