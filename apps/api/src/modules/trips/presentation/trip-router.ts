import { Router } from 'express';
import { z } from 'zod';

import { SaveTripRequestSchema } from '@app/contracts';
import type { TripList } from '@app/contracts';

import type { Authorize } from '../../sessions/presentation/authorize';
import type { TripService } from '../application/trip-service';

const ParamsSchema = z.object({ tripId: z.uuid() });
const HeadersSchema = z.object({ 'idempotency-key': z.uuid() });

export function createTripRouter(service: TripService, authorize: Authorize): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const userId = await authorize(req);
    const { 'idempotency-key': key } = HeadersSchema.parse(req.headers);
    const { trip, created } = await service.save(
      userId,
      SaveTripRequestSchema.parse(req.body),
      key,
    );
    res.status(created ? 201 : 200).json(trip);
  });

  router.get('/', async (req, res) => {
    const body: TripList = { trips: await service.list(await authorize(req)) };
    res.json(body);
  });

  router.get('/:tripId', async (req, res) => {
    const userId = await authorize(req);
    res.json(await service.get(userId, ParamsSchema.parse(req.params).tripId));
  });

  router.delete('/:tripId', async (req, res) => {
    const userId = await authorize(req);
    await service.delete(userId, ParamsSchema.parse(req.params).tripId);
    res.status(204).end();
  });

  router.delete('/', async (req, res) => {
    await service.deleteAll(await authorize(req));
    res.status(204).end();
  });

  return router;
}
