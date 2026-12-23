import type { Request } from 'express';

import { unauthenticated } from '../../../platform/http/errors';
import type { SessionService } from '../application/session-service';
import type { SessionCookie } from './session-cookie';

/** Resolves to the calling user's ID, or rejects the request with 401. */
export type Authorize = (req: Request) => Promise<string>;

export const createAuthorize =
  (service: SessionService, cookie: SessionCookie): Authorize =>
  async (req) => {
    const session = await service.authenticate(cookie.read(req));
    if (!session) throw unauthenticated();
    return session.userId;
  };
