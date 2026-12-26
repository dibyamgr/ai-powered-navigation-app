import { Router } from 'express';
import { z } from 'zod';

import { SavePlaceRequestSchema } from '@app/contracts';
import type { SavedPlaceList } from '@app/contracts';

import type { Authorize } from '../../sessions/presentation/authorize';
import type { SavedPlaceService } from '../application/saved-place-service';

const ParamsSchema = z.object({ id: z.uuid() });

export function createSavedPlaceRouter(service: SavedPlaceService, authorize: Authorize): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const body: SavedPlaceList = { places: await service.list(await authorize(req)) };
    res.json(body);
  });

  router.post('/', async (req, res) => {
    const userId = await authorize(req);
    res.json(await service.save(userId, SavePlaceRequestSchema.parse(req.body)));
  });

  router.delete('/:id', async (req, res) => {
    const userId = await authorize(req);
    await service.delete(userId, ParamsSchema.parse(req.params).id);
    res.status(204).end();
  });

  return router;
}
