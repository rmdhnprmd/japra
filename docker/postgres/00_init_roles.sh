#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# JapraERP Containerized PostgreSQL 16+ 9-Role Least-Privilege Bootstrap
# Reads role passwords strictly from environment variables (zero hardcoded secrets).
# =============================================================================

: "${DB_MIGRATOR_PASSWORD:?DB_MIGRATOR_PASSWORD is required}"
: "${DB_RUNTIME_PASSWORD:?DB_RUNTIME_PASSWORD is required}"
: "${DB_AUDIT_PASSWORD:?DB_AUDIT_PASSWORD is required}"
: "${DB_COMPLIANCE_PASSWORD:?DB_COMPLIANCE_PASSWORD is required}"
: "${DB_AUTH_LOOKUP_PASSWORD:?DB_AUTH_LOOKUP_PASSWORD is required}"
: "${DB_PLATFORM_AUTH_PASSWORD:?DB_PLATFORM_AUTH_PASSWORD is required}"
: "${DB_PLATFORM_CMS_PASSWORD:?DB_PLATFORM_CMS_PASSWORD is required}"
: "${DB_SUPER_ADMIN_PASSWORD:?DB_SUPER_ADMIN_PASSWORD is required}"

APP_DB="${DB_DATABASE:-japra_erp}"

psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER}" --dbname postgres \
  -v app_db="${APP_DB}" \
  -v migrator_pw="${DB_MIGRATOR_PASSWORD}" \
  -v runtime_pw="${DB_RUNTIME_PASSWORD}" \
  -v audit_pw="${DB_AUDIT_PASSWORD}" \
  -v compliance_pw="${DB_COMPLIANCE_PASSWORD}" \
  -v auth_lookup_pw="${DB_AUTH_LOOKUP_PASSWORD}" \
  -v platform_auth_pw="${DB_PLATFORM_AUTH_PASSWORD}" \
  -v platform_cms_pw="${DB_PLATFORM_CMS_PASSWORD}" \
  -v super_admin_pw="${DB_SUPER_ADMIN_PASSWORD}" <<'EOSQL'
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'japra_owner') THEN
        CREATE ROLE japra_owner WITH NOLOGIN BYPASSRLS;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_migrator') THEN
        EXECUTE format('CREATE ROLE app_migrator WITH LOGIN NOBYPASSRLS PASSWORD %L', :'migrator_pw');
    END IF;
    GRANT japra_owner TO app_migrator WITH INHERIT FALSE, SET TRUE;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
        EXECUTE format('CREATE ROLE app_runtime WITH LOGIN NOBYPASSRLS PASSWORD %L', :'runtime_pw');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_audit_writer') THEN
        EXECUTE format('CREATE ROLE app_audit_writer WITH LOGIN NOBYPASSRLS PASSWORD %L', :'audit_pw');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_compliance_worker') THEN
        EXECUTE format('CREATE ROLE app_compliance_worker WITH LOGIN NOBYPASSRLS PASSWORD %L', :'compliance_pw');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_auth_lookup') THEN
        EXECUTE format('CREATE ROLE app_auth_lookup WITH LOGIN NOBYPASSRLS PASSWORD %L', :'auth_lookup_pw');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform_auth') THEN
        EXECUTE format('CREATE ROLE app_platform_auth WITH LOGIN NOBYPASSRLS PASSWORD %L', :'platform_auth_pw');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform_cms') THEN
        EXECUTE format('CREATE ROLE app_platform_cms WITH LOGIN NOBYPASSRLS PASSWORD %L', :'platform_cms_pw');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_super_admin') THEN
        EXECUTE format('CREATE ROLE app_super_admin WITH LOGIN BYPASSRLS PASSWORD %L', :'super_admin_pw');
    END IF;
END
$$;

SELECT format('CREATE DATABASE %I OWNER app_migrator', :'app_db')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'app_db')\gexec
EOSQL

psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER}" --dbname "${APP_DB}" <<'EOSQL'
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO app_migrator;
GRANT ALL ON SCHEMA public TO app_migrator;
GRANT USAGE, CREATE ON SCHEMA public TO japra_owner;
GRANT USAGE ON SCHEMA public TO app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;
EOSQL

psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER}" --dbname postgres <<EOSQL
GRANT CONNECT ON DATABASE "${APP_DB}" TO app_migrator, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;
EOSQL
