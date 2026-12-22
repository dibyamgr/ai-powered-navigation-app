import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';

import * as schema from './schema';

/** Driver-independent handle, so repositories also run against the in-process test database. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export function createDatabase(connectionString: string, onPoolError: (error: Error) => void) {
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 3_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 5_000,
  });
  // An unhandled error on an idle connection would otherwise terminate the process.
  pool.on('error', onPoolError);
  const db: Database = drizzle(pool, { schema });
  return { db, close: () => pool.end() };
}
