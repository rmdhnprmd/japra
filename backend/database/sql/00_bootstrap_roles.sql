-- =============================================================================
-- JapraERP Sprint 0 — PostgreSQL 16+ 9-Role Least-Privilege Bootstrap Script
-- Spec: tech-stack/04-backend-database-orm.md (§2 & §6)
--
-- Run as PostgreSQL superuser (e.g. postgres):
--   psql -h 127.0.0.1 -p 5432 -U postgres -f backend/database/sql/00_bootstrap_roles.sql
--
-- Note: Change local dev passwords via KMS/Secrets Manager before production.
-- =============================================================================

DO $$
BEGIN
    -- 1. Non-login owner for isolated SECURITY DEFINER functions (BYPASSRLS)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'japra_owner') THEN
        CREATE ROLE japra_owner WITH NOLOGIN BYPASSRLS;
    END IF;

    -- 2. DDL & Migrations owner (NOBYPASSRLS; SET-only membership in japra_owner for SECURITY DEFINER functions)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_migrator') THEN
        CREATE ROLE app_migrator WITH LOGIN NOBYPASSRLS PASSWORD 'japra_migrator_local';
    END IF;
    GRANT japra_owner TO app_migrator WITH INHERIT FALSE, SET TRUE;

    -- 3. Runtime Application Pool (Octane / Horizon; NOBYPASSRLS)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
        CREATE ROLE app_runtime WITH LOGIN NOBYPASSRLS PASSWORD 'japra_runtime_local';
    END IF;

    -- 4. Independent Immutable Audit Writer (INSERT-only on activity_logs; NOBYPASSRLS)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_audit_writer') THEN
        CREATE ROLE app_audit_writer WITH LOGIN NOBYPASSRLS PASSWORD 'japra_audit_local';
    END IF;

    -- 5. UU PDP PII Redaction, Sample Data Purge, & Tiered Hard Purge Worker (NOBYPASSRLS)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_compliance_worker') THEN
        CREATE ROLE app_compliance_worker WITH LOGIN NOBYPASSRLS PASSWORD 'japra_compliance_local';
    END IF;

    -- 6. Narrow Pre-Login Credential Lookup (Tab 1 & Tab 2; NOBYPASSRLS)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_auth_lookup') THEN
        CREATE ROLE app_auth_lookup WITH LOGIN NOBYPASSRLS PASSWORD 'japra_auth_lookup_local';
    END IF;

    -- 7. Internal Platform Auth (admin.japra.com; NOBYPASSRLS)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform_auth') THEN
        CREATE ROLE app_platform_auth WITH LOGIN NOBYPASSRLS PASSWORD 'japra_platform_auth_local';
    END IF;

    -- 8. Isolated Public CMS Editor (Option B; zero access to tenant tables; NOBYPASSRLS)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform_cms') THEN
        CREATE ROLE app_platform_cms WITH LOGIN NOBYPASSRLS PASSWORD 'japra_platform_cms_local';
    END IF;

    -- 9. Global Platform Operations Console (BYPASSRLS)
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_super_admin') THEN
        CREATE ROLE app_super_admin WITH LOGIN BYPASSRLS PASSWORD 'japra_super_admin_local';
    END IF;
END
$$;

-- Create development and testing databases owned by app_migrator if missing
SELECT 'CREATE DATABASE japra_erp OWNER app_migrator'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'japra_erp')\gexec

SELECT 'CREATE DATABASE japra_erp_testing OWNER app_migrator'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'japra_erp_testing')\gexec

-- Configure privileges on japra_erp
\connect japra_erp
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO app_migrator;
GRANT ALL ON SCHEMA public TO app_migrator;
GRANT USAGE, CREATE ON SCHEMA public TO japra_owner;
GRANT USAGE ON SCHEMA public TO app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;
GRANT CONNECT ON DATABASE japra_erp TO app_migrator, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;

-- Configure privileges on japra_erp_testing
\connect japra_erp_testing
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO app_migrator;
GRANT ALL ON SCHEMA public TO app_migrator;
GRANT USAGE, CREATE ON SCHEMA public TO japra_owner;
GRANT USAGE ON SCHEMA public TO app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;
GRANT CONNECT ON DATABASE japra_erp_testing TO app_migrator, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;

