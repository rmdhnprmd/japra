<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP Sprint 1 migration requires PostgreSQL 16+.');
        }

        DB::unprepared(<<<'SQL'
-- 1. Auth, MFA, & Onboarding Columns (PRD 12 & PRD 13)
ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS selected_plan_intent VARCHAR(20) NOT NULL DEFAULT 'TRIAL'
        CHECK (selected_plan_intent IN ('TRIAL', 'BASIC', 'BUSINESS', 'ENTERPRISE', 'CUSTOM')),
    ADD COLUMN IF NOT EXISTS is_single_approver_mode BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS has_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE branches
    ADD COLUMN IF NOT EXISTS address TEXT NULL,
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS active_roles JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS mfa_secret TEXT NULL,
    ADD COLUMN IF NOT EXISTS mfa_recovery_codes JSONB NULL,
    ADD COLUMN IF NOT EXISTS online_pin_failed_attempts SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS online_pin_locked_until TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ NULL;

ALTER TABLE platform_users
    ADD COLUMN IF NOT EXISTS mfa_secret TEXT NULL,
    ADD COLUMN IF NOT EXISTS mfa_recovery_codes JSONB NULL,
    ADD COLUMN IF NOT EXISTS allowed_ips JSONB NULL;

-- 2. Enforce FORCE ROW LEVEL SECURITY on tenants while preserving pre-login lookup
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenants_auth_lookup_select ON tenants;
CREATE POLICY tenants_auth_lookup_select ON tenants
    AS PERMISSIVE FOR SELECT
    TO app_auth_lookup
    USING (true);

DROP POLICY IF EXISTS tenants_compliance_select ON tenants;
CREATE POLICY tenants_compliance_select ON tenants
    AS PERMISSIVE FOR SELECT
    TO app_compliance_worker
    USING (true);

DROP POLICY IF EXISTS tenants_compliance_update ON tenants;
CREATE POLICY tenants_compliance_update ON tenants
    AS PERMISSIVE FOR UPDATE
    TO app_compliance_worker
    USING (id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenants_migrator_all ON tenants;
CREATE POLICY tenants_migrator_all ON tenants
    AS PERMISSIVE FOR ALL
    TO app_migrator
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS tenants_runtime_select ON tenants;
CREATE POLICY tenants_runtime_select ON tenants
    AS PERMISSIVE FOR SELECT
    TO app_runtime
    USING (id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS tenants_runtime_insert_trial ON tenants;
CREATE POLICY tenants_runtime_insert_trial ON tenants
    AS PERMISSIVE FOR INSERT
    TO app_runtime
    WITH CHECK (
        status = 'TRIAL'
        AND subscription_tier = 'TRIAL'
        AND id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS tenants_runtime_update ON tenants;
CREATE POLICY tenants_runtime_update ON tenants
    AS PERMISSIVE FOR UPDATE
    TO app_runtime
    USING (id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 3. Narrow Grants for Signup, Onboarding & Sample Data Purge
GRANT INSERT, UPDATE ON tenants TO app_runtime;
GRANT UPDATE (has_sample_data, updated_at) ON tenants TO app_compliance_worker;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
REVOKE INSERT, UPDATE ON tenants FROM app_runtime;
REVOKE UPDATE ON tenants FROM app_compliance_worker;

DROP POLICY IF EXISTS tenants_runtime_update ON tenants;
DROP POLICY IF EXISTS tenants_runtime_insert_trial ON tenants;
DROP POLICY IF EXISTS tenants_runtime_select ON tenants;
DROP POLICY IF EXISTS tenants_migrator_all ON tenants;
DROP POLICY IF EXISTS tenants_compliance_update ON tenants;
DROP POLICY IF EXISTS tenants_compliance_select ON tenants;
DROP POLICY IF EXISTS tenants_auth_lookup_select ON tenants;

ALTER TABLE tenants NO FORCE ROW LEVEL SECURITY;
ALTER TABLE tenants DISABLE ROW LEVEL SECURITY;

ALTER TABLE platform_users
    DROP COLUMN IF EXISTS allowed_ips,
    DROP COLUMN IF EXISTS mfa_recovery_codes,
    DROP COLUMN IF EXISTS mfa_secret;

ALTER TABLE users
    DROP COLUMN IF EXISTS last_active_at,
    DROP COLUMN IF EXISTS email_verified_at,
    DROP COLUMN IF EXISTS online_pin_locked_until,
    DROP COLUMN IF EXISTS online_pin_failed_attempts,
    DROP COLUMN IF EXISTS mfa_recovery_codes,
    DROP COLUMN IF EXISTS mfa_secret,
    DROP COLUMN IF EXISTS phone_number;

ALTER TABLE branches
    DROP COLUMN IF EXISTS active_roles,
    DROP COLUMN IF EXISTS phone_number,
    DROP COLUMN IF EXISTS address;

ALTER TABLE tenants
    DROP COLUMN IF EXISTS has_sample_data,
    DROP COLUMN IF EXISTS is_single_approver_mode,
    DROP COLUMN IF EXISTS selected_plan_intent;
SQL);
    }
};

