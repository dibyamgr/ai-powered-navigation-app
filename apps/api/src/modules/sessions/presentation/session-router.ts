import { Router } from 'express';
import type { Response } from 'express';

import type { Session } from '@app/contracts';

import { unauthenticated } from '../../../platform/http/errors';
import type { SessionService } from '../application/session-service';
import type { SessionCookie } from './session-cookie';

export function createSessionRouter(service: SessionService, cookie: SessionCookie): Router {
  const router = Router();
  const respond = (res: Response, status: number, token: string, expiresAt: Date) => {
    cookie.write(res, token, expiresAt);
    const body: Session = { expiresAt: expiresAt.toISOString() };
    res.status(status).json(body);
  };

  /** Resumes the caller's session, or starts one when none is valid. */
  router.post('/', async (req, res) => {
    const token = cookie.read(req);
    const existing = await service.authenticate(token);
    if (existing && token) {
      respond(res, 200, token, existing.expiresAt);
      return;
    }
    const created = await service.start();
    respond(res, 201, created.token, created.expiresAt);
  });

  /** Deletes the anonymous user and all trips, preferences and sessions. */
  router.delete('/', async (req, res) => {
    const session = await service.authenticate(cookie.read(req));
    if (!session) throw unauthenticated();
    await service.deleteAllData(session.userId);
    cookie.clear(res);
    res.status(204).end();
  });

  return router;
}
