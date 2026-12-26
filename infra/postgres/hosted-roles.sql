-- Run once as the owner of a hosted database, before the first migration.
-- Replace the password first. The API connects as nav_app, which can change rows but not tables.
CREATE ROLE nav_app LOGIN PASSWORD 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';
GRANT USAGE ON SCHEMA public TO nav_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nav_app;
