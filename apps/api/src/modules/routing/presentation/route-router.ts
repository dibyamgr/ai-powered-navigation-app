import { Router } from 'express';

import { RouteRequestSchema } from '@app/contracts';

import type { Authorize } from '../../sessions/presentation/authorize';
import type { RouteService } from '../application/route-service';

export function createRouteRouter(routes: RouteService, authorize: Authorize): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    await authorize(req);
    res.json(await routes.plan(RouteRequestSchema.parse(req.body)));
  });
  return router;
}
