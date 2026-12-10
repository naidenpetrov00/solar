-- Run once as the bootstrap account against a fresh Solar database.
\set ON_ERROR_STOP on
BEGIN;

CREATE ROLE solar_app LOGIN;
CREATE ROLE solar_migrator LOGIN;

SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database())
\gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO solar_app', current_database())
\gexec
SELECT format('GRANT CONNECT, CREATE ON DATABASE %I TO solar_migrator', current_database())
\gexec

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO solar_app;
GRANT USAGE, CREATE ON SCHEMA public TO solar_migrator;

ALTER DEFAULT PRIVILEGES FOR ROLE solar_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO solar_app;
ALTER DEFAULT PRIVILEGES FOR ROLE solar_migrator IN SCHEMA public
  GRANT USAGE ON SEQUENCES TO solar_app;

COMMIT;
