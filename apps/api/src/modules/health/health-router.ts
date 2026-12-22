import { Router } from 'express';

import type { Health } from '@app/contracts';

export function createHealthRouter(checkDatabase: () => Promise<unknown>): Router {
  const router = Router();

  router.get('/live', (_req, res) => {
    const body: Health = { status: 'ok' };
    res.json(body);
  });

  router.get('/ready', async (req, res) => {
    try {
      await checkDatabase();
      const body: Health = { status: 'ok' };
      res.json(body);
    } catch (error) {
      req.log.warn({ err: error }, 'readiness check failed');
      const body: Health = { status: 'unavailable' };
      res.status(503).json(body);
    }
  });

  return router;
}
