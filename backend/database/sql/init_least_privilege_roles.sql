-- =============================================================================
-- FreshCost — PostgreSQL Least-Privilege Roles Bootstrap
-- Run once as superuser / database admin role before running migrations.
-- Replace placeholder passwords in production before executing.
-- =============================================================================

CREATE ROLE freshcost_migrator WITH LOGIN PASSWORD 'CHANGE_ME_MIGRATOR'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION;

CREATE ROLE freshcost_app WITH LOGIN PASSWORD 'CHANGE_ME_APP'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION;

CREATE ROLE freshcost_test WITH LOGIN PASSWORD 'CHANGE_ME_TEST'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION;

CREATE DATABASE freshcost_db OWNER freshcost_migrator;
CREATE DATABASE freshcost_db_test OWNER freshcost_test;

-- Execute connected to freshcost_db (\c freshcost_db):
REVOKE ALL ON DATABASE freshcost_db FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;

GRANT CONNECT ON DATABASE freshcost_db TO freshcost_migrator, freshcost_app;
GRANT USAGE, CREATE ON SCHEMA public TO freshcost_migrator;
GRANT USAGE ON SCHEMA public TO freshcost_app;

ALTER DEFAULT PRIVILEGES FOR ROLE freshcost_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO freshcost_app;

ALTER DEFAULT PRIVILEGES FOR ROLE freshcost_migrator IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO freshcost_app;

-- Execute connected to freshcost_db_test (\c freshcost_db_test):
REVOKE ALL ON DATABASE freshcost_db_test FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE freshcost_db_test TO freshcost_test;
GRANT USAGE, CREATE ON SCHEMA public TO freshcost_test;
