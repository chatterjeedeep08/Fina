-- Grants for the two application roles. Run while connected to the fina
-- database as a superuser (local) or the RDS master user (staging/prod),
-- after fina_owner and fina_app exist.
--
-- fina_owner owns the schema and runs migrations.
-- fina_app is what the API and worker connect as: table privileges only,
-- no ownership, no BYPASSRLS, so row-level security always applies.

ALTER SCHEMA public OWNER TO fina_owner;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO fina_app;

ALTER ROLE fina_app NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;

ALTER DEFAULT PRIVILEGES FOR ROLE fina_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fina_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fina_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO fina_app;

-- pg-boss keeps its queue tables in the pgboss schema. fina_owner creates it
-- during migrations; fina_app (the worker) only reads and writes rows.
CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION fina_owner;
GRANT USAGE ON SCHEMA pgboss TO fina_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fina_owner IN SCHEMA pgboss
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fina_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fina_owner IN SCHEMA pgboss
  GRANT USAGE, SELECT ON SEQUENCES TO fina_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fina_owner IN SCHEMA pgboss
  GRANT EXECUTE ON FUNCTIONS TO fina_app;
