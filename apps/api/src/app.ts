import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import type { PlannerService } from './ai/orchestrator/planner-service';
import { createPlannerRouter } from './ai/presentation/planner-router';
import { createSpeechRouter } from './ai/presentation/speech-router';
import type { TranscriptionProvider } from './ai/providers/transcription-provider';
import { createHealthRouter } from './modules/health/health-router';
import type { MappingProvider } from './modules/places/application/mapping-provider';
import { createPlaceRouter } from './modules/places/presentation/place-router';
import type { RouteService } from './modules/routing/application/route-service';
import { createRouteRouter } from './modules/routing/presentation/route-router';
import type { SessionService } from './modules/sessions/application/session-service';
import { createAuthorize } from './modules/sessions/presentation/authorize';
import { SessionCookie } from './modules/sessions/presentation/session-cookie';
import { createSessionRouter } from './modules/sessions/presentation/session-router';
import type { TripService } from './modules/trips/application/trip-service';
import { createTripRouter } from './modules/trips/presentation/trip-router';
import { errorHandler, notFoundHandler } from './platform/http/error-handler';
import { corsPolicy, rejectForeignWrites, requestLimit } from './platform/http/security';
import { requestLogger } from './platform/logging/logger';

export interface AppDependencies {
  logger: Logger;
  sessions: SessionService;
  maps: MappingProvider;
  routes: RouteService;
  trips: TripService;
  planner: PlannerService;
  speech: TranscriptionProvider;
  checkDatabase: () => Promise<unknown>;
  webOrigins: string[];
  secureCookies: boolean;
  trustProxyHops: number;
  requestsPerMinute?: number;
  /** Tighter limit for endpoints that call the paid mapping provider. */
  mapRequestsPerMinute?: number;
  /** Tightest limit, because one planner request makes several paid calls. */
  plannerRequestsPerMinute?: number;
  speechRequestsPerMinute?: number;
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

  const cookie = new SessionCookie(deps.secureCookies);
  const authorize = createAuthorize(deps.sessions, cookie);
  app.use('/api/session', createSessionRouter(deps.sessions, cookie));
  app.use(['/api/places', '/api/routes'], requestLimit(deps.mapRequestsPerMinute ?? 40));
  app.use('/api/places', createPlaceRouter(deps.maps, authorize));
  app.use('/api/routes', createRouteRouter(deps.routes, authorize));
  app.use('/api/planner', requestLimit(deps.plannerRequestsPerMinute ?? 10));
  app.use('/api/planner', createPlannerRouter(deps.planner, authorize));
  app.use('/api/speech', requestLimit(deps.speechRequestsPerMinute ?? 10));
  app.use('/api/speech', createSpeechRouter(deps.speech, authorize));
  app.use('/api/trips', createTripRouter(deps.trips, authorize));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
