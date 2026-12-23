import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/platform/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: 'postgres://nav_app:nav_app_dev@localhost:5432/navigation' },
});
