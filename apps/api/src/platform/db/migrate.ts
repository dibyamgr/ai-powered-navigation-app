import { resolve } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { z } from 'zod';

// Migrations use the owner role; the running API never receives this connection string.
const { DATABASE_MIGRATION_URL } = z
  .object({ DATABASE_MIGRATION_URL: z.string().min(1) })
  .parse(process.env);

const pool = new Pool({
  connectionString: DATABASE_MIGRATION_URL,
  max: 1,
  connectionTimeoutMillis: 5_000,
});

try {
  await migrate(drizzle(pool), { migrationsFolder: resolve('drizzle') });
  process.stdout.write('Migrations applied\n');
} finally {
  await pool.end();
}
