import { Router } from 'express';

import { PlannerRequestSchema } from '@app/contracts';

import type { Authorize } from '../../modules/sessions/presentation/authorize';
import type { PlannerService } from '../application/orchestration/planner-service';

export function createPlannerRouter(planner: PlannerService, authorize: Authorize): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const userId = await authorize(req);
    const request = PlannerRequestSchema.parse(req.body);
    res.json(await planner.reply(userId, request, res.get('X-Request-Id') ?? crypto.randomUUID()));
  });
  return router;
}
