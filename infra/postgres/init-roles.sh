#!/bin/sh
# Creates the schema owner used by migrations and the restricted role used by the API.
# Runs once, when the data volume is first created. The passwords are for local use only.
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'SQL'
CREATE ROLE nav_owner LOGIN PASSWORD 'nav_owner_dev';
CREATE ROLE nav_app LOGIN PASSWORD 'nav_app_dev';
CREATE DATABASE navigation OWNER nav_owner;
REVOKE ALL ON DATABASE navigation FROM PUBLIC;
GRANT CONNECT ON DATABASE navigation TO nav_app;
SQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname navigation <<'SQL'
GRANT USAGE ON SCHEMA public TO nav_app;
ALTER DEFAULT PRIVILEGES FOR ROLE nav_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nav_app;
SQL
