<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
-- 1. Expand platform_users role check to include OPS_BILLING (PRD 15 §2)
ALTER TABLE platform_users DROP CONSTRAINT IF EXISTS platform_users_platform_role_check;
ALTER TABLE platform_users
    ADD CONSTRAINT platform_users_platform_role_check
    CHECK (platform_role IN ('SUPER_ADMIN', 'OPS_BILLING', 'PLATFORM_SUPPORT', 'COMPLIANCE_OFFICER', 'CONTENT_EDITOR'));

-- 2. Expand demo_requests statuses & tracking metadata (PRD 15 §4.1)
ALTER TABLE demo_requests DROP CONSTRAINT IF EXISTS demo_requests_status_check;
ALTER TABLE demo_requests
    ADD CONSTRAINT demo_requests_status_check
    CHECK (status IN ('NEW', 'CONTACTED', 'QUALIFIED', 'SCHEDULED_DEMO', 'CONVERTED', 'ARCHIVED'));

ALTER TABLE demo_requests
    ADD COLUMN IF NOT EXISTS assigned_to UUID NULL REFERENCES platform_users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS follow_up_notes TEXT NULL;

-- 3. Extend tenants with contract quota overrides & lifecycle timestamps (PRD 15 §4.1)
ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS contract_quota_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS hard_suspended_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS purge_scheduled_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS cold_storage_archive_ref VARCHAR(255) NULL;

-- 4. Extend public_site_contents with draft/publish workflow (PRD 15 §4.4 Option B)
ALTER TABLE public_site_contents
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PUBLISHED')),
    ADD COLUMN IF NOT EXISTS draft_payload JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 5. Module Catalog (Global Platform Table)
CREATE TABLE platform_modules (
    id UUID PRIMARY KEY,
    code VARCHAR(60) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'CORE_ADDON'
        CHECK (category IN ('CORE_ADDON', 'INDUSTRY_CUSTOM')),
    description TEXT NULL,
    monthly_price NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (monthly_price >= 0),
    eligible_tiers JSONB NOT NULL DEFAULT '["BUSINESS", "ENTERPRISE", "CUSTOM"]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. SaaS Subscription Invoices (Global Platform Billing Ledger)
CREATE TABLE platform_subscription_invoices (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    plan_code VARCHAR(30) NOT NULL,
    invoice_number VARCHAR(60) NOT NULL UNIQUE,
    billing_period_start DATE NOT NULL,
    billing_period_end DATE NOT NULL,
    subtotal_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (subtotal_amount >= 0),
    tax_ppn_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (tax_ppn_amount >= 0),
    total_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (total_amount >= 0),
    efaktur_serial VARCHAR(60) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ISSUED'
        CHECK (status IN ('DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'VOID')),
    due_date DATE NOT NULL,
    paid_at TIMESTAMPTZ NULL,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES platform_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_platform_sub_invoices_tenant_status
    ON platform_subscription_invoices (tenant_id, status, due_date DESC);

-- 7. Recovery Protocol Queue (4 Legal Documents Checklist — PRD 15 §4.1)
CREATE TABLE platform_recovery_requests (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    request_type VARCHAR(40) NOT NULL
        CHECK (request_type IN ('SINGLE_OWNER_2FA_RESET', 'COLD_STORAGE_ARCHIVE_DOWNLOAD')),
    requester_name VARCHAR(150) NOT NULL,
    requester_email VARCHAR(255) NOT NULL,
    target_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ktp_verified BOOLEAN NOT NULL DEFAULT FALSE,
    nib_verified BOOLEAN NOT NULL DEFAULT FALSE,
    siup_verified BOOLEAN NOT NULL DEFAULT FALSE,
    akta_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verification_notes TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    decided_by UUID NULL REFERENCES platform_users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ NULL,
    signed_download_token VARCHAR(128) NULL,
    signed_download_expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_platform_recovery_status
    ON platform_recovery_requests (status, created_at DESC);

-- 8. Tenant Module Entitlements (Tenant-Scoped WITH FORCE RLS)
CREATE TABLE tenant_module_entitlements (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    module_code VARCHAR(60) NOT NULL REFERENCES platform_modules(code) ON DELETE CASCADE,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    source VARCHAR(30) NOT NULL DEFAULT 'PLATFORM_OVERRIDE'
        CHECK (source IN ('PLAN_INCLUDED', 'ADDON_SUBSCRIPTION', 'PLATFORM_OVERRIDE')),
    enabled_by UUID NULL REFERENCES platform_users(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tenant_module_entitlement UNIQUE (tenant_id, module_code)
);

-- 9. Support & Read-Only Impersonate Sessions (Tenant-Scoped WITH FORCE RLS, 60m max)
CREATE TABLE platform_support_sessions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    platform_user_id UUID NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'ACTIVE', 'EXPIRED', 'REVOKED')),
    approved_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ NULL,
    handoff_token_hash VARCHAR(64) NULL,
    handoff_expires_at TIMESTAMPTZ NULL,
    session_expires_at TIMESTAMPTZ NULL,
    ended_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_platform_support_sessions_tenant_status
    ON platform_support_sessions (tenant_id, status, created_at DESC);

-- 10. Enable FORCE ROW LEVEL SECURITY + tenant_isolation_policy on tenant-scoped tables
ALTER TABLE tenant_module_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_module_entitlements FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON tenant_module_entitlements;
CREATE POLICY tenant_isolation_policy ON tenant_module_entitlements
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE platform_support_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_support_sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON platform_support_sessions;
CREATE POLICY tenant_isolation_policy ON platform_support_sessions
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 11. Least-Privilege Role Grants
REVOKE ALL PRIVILEGES ON TABLE
    platform_modules,
    platform_subscription_invoices,
    platform_recovery_requests,
    tenant_module_entitlements,
    platform_support_sessions
FROM PUBLIC, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;

GRANT SELECT ON platform_modules, tenant_module_entitlements TO app_runtime;
GRANT SELECT, UPDATE ON platform_support_sessions TO app_runtime;

GRANT SELECT, DELETE ON tenant_module_entitlements, platform_support_sessions TO app_compliance_worker;

GRANT SELECT, INSERT, UPDATE, DELETE ON
    platform_modules,
    platform_subscription_invoices,
    platform_recovery_requests,
    tenant_module_entitlements,
    platform_support_sessions
TO app_super_admin;
SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS platform_support_sessions CASCADE;
DROP TABLE IF EXISTS tenant_module_entitlements CASCADE;
DROP TABLE IF EXISTS platform_recovery_requests CASCADE;
DROP TABLE IF EXISTS platform_subscription_invoices CASCADE;
DROP TABLE IF EXISTS platform_modules CASCADE;

ALTER TABLE public_site_contents
    DROP COLUMN IF EXISTS status,
    DROP COLUMN IF EXISTS draft_payload;

ALTER TABLE tenants
    DROP COLUMN IF EXISTS contract_quota_overrides,
    DROP COLUMN IF EXISTS suspended_at,
    DROP COLUMN IF EXISTS hard_suspended_at,
    DROP COLUMN IF EXISTS purge_scheduled_at,
    DROP COLUMN IF EXISTS cold_storage_archive_ref;

ALTER TABLE demo_requests
    DROP COLUMN IF EXISTS assigned_to,
    DROP COLUMN IF EXISTS follow_up_notes;
SQL);
    }
};
