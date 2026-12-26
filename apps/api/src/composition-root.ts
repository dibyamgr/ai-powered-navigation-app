import { sql } from 'drizzle-orm';
import type { Logger } from 'pino';

import { ConversationStore, LocalKnowledge, PlannerService, SpeechService } from './ai';
import { LOCAL_NOTES } from './ai/infrastructure/knowledge/local-notes';
import { OpenAiModelProvider } from './ai/infrastructure/providers/openai/openai-model-provider';
import { OpenAiTextEmbedder } from './ai/infrastructure/providers/openai/openai-text-embedder';
import { OpenAiTranscriptionProvider } from './ai/infrastructure/providers/openai/openai-transcription-provider';
import { DrizzlePlannerLog } from './ai/infrastructure/telemetry/drizzle-planner-log';
import { FakeModelProvider } from './ai/testing/fake-model-provider';
import { FakeTextEmbedder } from './ai/testing/fake-text-embedder';
import { FakeTranscriptionProvider } from './ai/testing/fake-transcription-provider';
import { createApp } from './app';
import { NoteService } from './modules/notes/application/note-service';
import { DrizzleNoteRepository } from './modules/notes/infrastructure/drizzle-note-repository';
import { FakeMappingProvider } from './modules/places/infrastructure/fake-mapping-provider';
import { GoogleMappingProvider } from './modules/places/infrastructure/google-mapping-provider';
import { RouteService } from './modules/routing/application/route-service';
import { RetentionService } from './modules/retention/application/retention-service';
import { DrizzleRetentionRepository } from './modules/retention/infrastructure/drizzle-retention-repository';
import { SavedPlaceService } from './modules/saved-places/application/saved-place-service';
import { DrizzleSavedPlaceRepository } from './modules/saved-places/infrastructure/drizzle-saved-place-repository';
import { SessionService } from './modules/sessions/application/session-service';
import { DrizzleSessionRepository } from './modules/sessions/infrastructure/drizzle-session-repository';
import { TripService } from './modules/trips/application/trip-service';
import { DrizzleTripRepository } from './modules/trips/infrastructure/drizzle-trip-repository';
import type { Config } from './platform/config/config';
import { createDatabase } from './platform/db/client';

export function compose(config: Config, logger: Logger) {
  const { db, close } = createDatabase(config.databaseUrl, (error) => {
    logger.error({ err: error }, 'idle database connection failed');
  });

  const maps = config.googleMapsKey
    ? new GoogleMappingProvider(config.googleMapsKey)
    : new FakeMappingProvider();
  const routes = new RouteService(maps);
  const knowledge = new LocalKnowledge(
    LOCAL_NOTES,
    config.ai.openAiKey ? new OpenAiTextEmbedder(config.ai.openAiKey) : new FakeTextEmbedder(),
  );
  // Saves the first question the wait. A failure is not fatal, because a search tries again.
  knowledge.prepare().catch((error: unknown) => {
    logger.warn({ err: error }, 'local notes not prepared');
  });
  const savedPlaces = new SavedPlaceService(new DrizzleSavedPlaceRepository(db), maps);
  const notes = new NoteService(new DrizzleNoteRepository(db));
  const planner = new PlannerService({
    model: config.ai.openAiKey
      ? new OpenAiModelProvider(config.ai.openAiKey, config.ai.model)
      : new FakeModelProvider(),
    maps,
    routes,
    knowledge,
    notes,
    savedPlaces,
    conversations: new ConversationStore(),
    log: new DrizzlePlannerLog(db),
    logger,
    timeoutMs: config.ai.timeoutMs,
  });

  const app = createApp({
    logger,
    sessions: new SessionService(new DrizzleSessionRepository(db), config.sessionSecret),
    maps,
    routes,
    planner,
    speech: new SpeechService(
      config.ai.openAiKey
        ? new OpenAiTranscriptionProvider(config.ai.openAiKey)
        : new FakeTranscriptionProvider(),
    ),
    trips: new TripService(new DrizzleTripRepository(db), maps.source),
    savedPlaces,
    notes,
    checkDatabase: () => db.execute(sql`select 1`),
    webOrigins: config.webOrigins,
    secureCookies: config.isProduction,
    trustProxyHops: config.trustProxyHops,
  });

  const retention = new RetentionService(new DrizzleRetentionRepository(db), logger);
  return { app, retention, close };
}
