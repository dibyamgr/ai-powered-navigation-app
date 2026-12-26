import { resolve } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import request from 'supertest';

import { ConversationStore } from '../ai/orchestrator/conversation';
import { PlannerService } from '../ai/orchestrator/planner-service';
import { FakeModelProvider } from '../ai/providers/fake-model-provider';
import type { ModelProvider } from '../ai/providers/model-provider';
import { FakeTranscriptionProvider } from '../ai/providers/transcription-provider';
import { LocalKnowledge } from '../ai/retrieval/local-knowledge';
import { LOCAL_NOTES } from '../ai/retrieval/local-notes';
import { FakeTextEmbedder } from '../ai/retrieval/text-embedder';
import { DrizzlePlannerLog } from '../ai/telemetry/planner-log';
import { createApp } from '../app';
import type { AppDependencies } from '../app';
import type { MappingProvider } from '../modules/places/application/mapping-provider';
import { FakeMappingProvider } from '../modules/places/infrastructure/fake-mapping-provider';
import { RouteService } from '../modules/routing/application/route-service';
import { SessionService } from '../modules/sessions/application/session-service';
import { DrizzleSessionRepository } from '../modules/sessions/infrastructure/drizzle-session-repository';
import { TripService } from '../modules/trips/application/trip-service';
import { DrizzleTripRepository } from '../modules/trips/infrastructure/drizzle-trip-repository';
import * as schema from '../platform/db/schema';
import { createLogger } from '../platform/logging/logger';

export const WEB_ORIGIN = 'http://localhost:5173';

interface PlannerOptions {
  model?: ModelProvider;
  timeoutMs?: number;
  knowledge?: LocalKnowledge;
}

/** The real application on an in-process PostgreSQL, with a fixed clock and captured logs. */
export function createTestApi() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  let now = new Date();
  let logs: string[] = [];

  const buildApp = (
    overrides: Partial<AppDependencies> = {},
    maps: MappingProvider = new FakeMappingProvider(),
    {
      model = new FakeModelProvider(),
      timeoutMs = 10_000,
      knowledge = new LocalKnowledge(LOCAL_NOTES, new FakeTextEmbedder()),
    }: PlannerOptions = {},
  ) => {
    const logger = createLogger('info', { write: (line) => void logs.push(line) });
    const routes = new RouteService(maps, () => now);
    return createApp({
      logger,
      sessions: new SessionService(new DrizzleSessionRepository(db), 's'.repeat(32), () => now),
      maps,
      routes,
      planner: new PlannerService({
        model,
        maps,
        routes,
        knowledge,
        conversations: new ConversationStore(() => now.getTime()),
        log: new DrizzlePlannerLog(db),
        logger,
        timeoutMs,
        now: () => now,
      }),
      speech: new FakeTranscriptionProvider(),
      trips: new TripService(new DrizzleTripRepository(db), maps.source),
      checkDatabase: () => Promise.resolve(),
      webOrigins: [WEB_ORIGIN],
      secureCookies: true,
      trustProxyHops: 0,
      ...overrides,
    });
  };

  return {
    db,
    buildApp,
    logs: () => logs.join(''),
    advance: (milliseconds: number) => {
      now = new Date(now.getTime() + milliseconds);
    },
    migrate: () => migrate(db, { migrationsFolder: resolve(import.meta.dirname, '../../drizzle') }),
    reset: async () => {
      now = new Date('2026-12-22T12:00:00Z');
      logs = [];
      await db.delete(schema.users);
    },
    close: () => client.close(),
    startSession: async () => {
      const response = await request(buildApp()).post('/api/session').expect(201);
      const header = response.get('Set-Cookie')?.[0] ?? '';
      return { response, header, cookie: header.split(';')[0] ?? '' };
    },
  };
}
