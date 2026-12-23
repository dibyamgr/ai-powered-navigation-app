import { createTestApi } from './test-api';

/** The API with an in-process database and fake providers, for browser tests. */
const { E2E_API_PORT, E2E_WEB_ORIGIN } = process.env;
if (!E2E_API_PORT || !E2E_WEB_ORIGIN)
  throw new Error('E2E_API_PORT and E2E_WEB_ORIGIN are required');

const api = createTestApi();
await api.migrate();
api
  .buildApp({
    webOrigins: [E2E_WEB_ORIGIN],
    secureCookies: false,
    requestsPerMinute: 10_000,
    mapRequestsPerMinute: 10_000,
    plannerRequestsPerMinute: 10_000,
    speechRequestsPerMinute: 10_000,
  })
  .listen(Number(E2E_API_PORT));
