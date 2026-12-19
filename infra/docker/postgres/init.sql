-- Runs once, when the local volume is first created.
-- Staging and production create the same roles with packages/db/sql/roles.sql.

CREATE ROLE fina_owner LOGIN PASSWORD 'fina_owner_local';
CREATE ROLE fina_app LOGIN PASSWORD 'fina_app_local';

CREATE DATABASE fina OWNER fina_owner;

\connect fina

-- Extensions that need a superuser locally. Migrations also run
-- CREATE EXTENSION IF NOT EXISTS, which is a no-op once these exist.
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS vector;

\i /fina/roles.sql
