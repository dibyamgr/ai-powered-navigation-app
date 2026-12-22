import { sql } from 'drizzle-orm';
import type { Logger } from 'pino';

import { createApp } from './app';
import { SessionService } from './modules/sessions/application/session-service';
import { DrizzleSessionRepository } from './modules/sessions/infrastructure/drizzle-session-repository';
import type { Config } from './platform/config/config';
import { createDatabase } from './platform/db/client';

export function compose(config: Config, logger: Logger) {
  const { db, close } = createDatabase(config.databaseUrl, (error) => {
    logger.error({ err: error }, 'idle database connection failed');
  });

  const app = createApp({
    logger,
    sessions: new SessionService(new DrizzleSessionRepository(db), config.sessionSecret),
    checkDatabase: () => db.execute(sql`select 1`),
    webOrigins: config.webOrigins,
    secureCookies: config.isProduction,
    trustProxyHops: config.trustProxyHops,
  });

  return { app, close };
}
