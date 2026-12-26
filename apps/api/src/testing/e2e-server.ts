import { LocalKnowledge } from '../ai/retrieval/local-knowledge';
import { LOCAL_NOTES } from '../ai/retrieval/local-notes';
import { FakeTextEmbedder } from '../ai/retrieval/text-embedder';
import { FakeMappingProvider } from '../modules/places/infrastructure/fake-mapping-provider';
import { createTestApi } from './test-api';

/** The API with an in-process database and fake providers, for browser tests. */
const { E2E_API_PORT, E2E_WEB_ORIGIN } = process.env;
if (!E2E_API_PORT || !E2E_WEB_ORIGIN)
  throw new Error('E2E_API_PORT and E2E_WEB_ORIGIN are required');

// These tests run on the real clock, so the notes must not expire.
const today = new Date().toISOString().slice(0, 10);
const knowledge = new LocalKnowledge(
  LOCAL_NOTES.map((note) => ({ ...note, asOf: today })),
  new FakeTextEmbedder(),
);

const api = createTestApi();
await api.migrate();
api
  .buildApp(
    {
      webOrigins: [E2E_WEB_ORIGIN],
      secureCookies: false,
      requestsPerMinute: 10_000,
      mapRequestsPerMinute: 10_000,
      plannerRequestsPerMinute: 10_000,
      speechRequestsPerMinute: 10_000,
    },
    new FakeMappingProvider(),
    { knowledge },
  )
  .listen(Number(E2E_API_PORT));
