import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import { createHealthRouter } from './modules/health/health-router';
import type { SessionService } from './modules/sessions/application/session-service';
import { SessionCookie } from './modules/sessions/presentation/session-cookie';
import { createSessionRouter } from './modules/sessions/presentation/session-router';
import { errorHandler, notFoundHandler } from './platform/http/error-handler';
import { corsPolicy, rejectForeignWrites, requestLimit } from './platform/http/security';
import { requestLogger } from './platform/logging/logger';

export interface AppDependencies {
  logger: Logger;
  sessions: SessionService;
  checkDatabase: () => Promise<unknown>;
  webOrigins: string[];
  secureCookies: boolean;
  trustProxyHops: number;
  requestsPerMinute?: number;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.set('trust proxy', deps.trustProxyHops);

  app.use(requestLogger(deps.logger));
  app.use(helmet());
  app.use('/health', createHealthRouter(deps.checkDatabase));

  app.use(corsPolicy(deps.webOrigins));
  app.use(requestLimit(deps.requestsPerMinute ?? 120));
  app.use(rejectForeignWrites(deps.webOrigins));
  app.use(express.json({ limit: '100kb' }));

  app.use(
    '/api/session',
    createSessionRouter(deps.sessions, new SessionCookie(deps.secureCookies)),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
