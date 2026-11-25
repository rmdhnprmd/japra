<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
-- Global & Platform Tables (Non-RLS)

CREATE TABLE plans (
    id UUID PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    monthly_price_per_branch NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    max_branches INT NULL,
    max_business_units INT NULL,
    max_pos_devices_per_branch INT NULL,
    included_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE system_holidays (
    id UUID PRIMARY KEY,
    holiday_date DATE NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE demo_requests (
    id UUID PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    work_email VARCHAR(255) NOT NULL,
    company_name VARCHAR(200) NOT NULL,
    phone_number VARCHAR(40) NULL,
    plan_interest VARCHAR(40) NULL,
    branch_count_range VARCHAR(40) NULL,
    notes TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'CONTACTED', 'QUALIFIED', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE public_site_contents (
    id UUID PRIMARY KEY,
    section_key VARCHAR(80) NOT NULL UNIQUE,
    locale VARCHAR(10) NOT NULL DEFAULT 'id',
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    version INT NOT NULL DEFAULT 1,
    published_at TIMESTAMPTZ NULL,
    updated_by UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE platform_users (
    id UUID PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    platform_role VARCHAR(40) NOT NULL CHECK (platform_role IN ('SUPER_ADMIN', 'PLATFORM_SUPPORT', 'COMPLIANCE_OFFICER', 'CONTENT_EDITOR')),
    is_mfa_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DEACTIVATED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE platform_personal_access_tokens (
    id UUID PRIMARY KEY,
    platform_user_id UUID NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    token VARCHAR(64) NOT NULL UNIQUE,
    abilities JSONB NOT NULL DEFAULT '["*"]'::jsonb,
    last_used_at TIMESTAMPTZ NULL,
    expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Strictly append-only platform audit log (ZERO UPDATE/DELETE/TRUNCATE for ALL roles)
CREATE TABLE platform_audit_logs (
    id UUID PRIMARY KEY,
    platform_user_id UUID NULL REFERENCES platform_users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    target_tenant_id UUID NULL,
    target_type VARCHAR(64) NULL,
    target_id UUID NULL,
    audit_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address INET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE tenants (
    id UUID PRIMARY KEY,
    legal_name VARCHAR(200) NOT NULL,
    display_name VARCHAR(200) NOT NULL,
    slug VARCHAR(80) NOT NULL UNIQUE,
    entity_type VARCHAR(20) NOT NULL CHECK (entity_type IN ('UMKM', 'CV', 'PT')),
    sod_profile VARCHAR(20) NOT NULL CHECK (sod_profile IN ('STRICT', 'LIGHT')),
    subscription_tier VARCHAR(20) NOT NULL DEFAULT 'TRIAL'
        CHECK (subscription_tier IN ('TRIAL', 'BASIC', 'BUSINESS', 'ENTERPRISE', 'CUSTOM')),
    status VARCHAR(30) NOT NULL DEFAULT 'TRIAL'
        CHECK (status IN ('TRIAL', 'ACTIVE', 'GRACE_PERIOD', 'SUSPENDED_READ_ONLY', 'HARD_SUSPENDED', 'ARCHIVED')),
    default_timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
    tax_id_vault_ref UUID NULL,
    is_pkp BOOLEAN NOT NULL DEFAULT FALSE,
    auditor_email VARCHAR(255) NULL,
    auditor_email_status VARCHAR(20) NOT NULL DEFAULT 'UNREGISTERED'
        CHECK (auditor_email_status IN ('UNREGISTERED', 'PENDING_VERIFICATION', 'VERIFIED', 'ROTATION_PENDING')),
    pin_cooling_ends_at TIMESTAMPTZ NULL,
    onboarding_step SMALLINT NOT NULL DEFAULT 1,
    onboarding_completed_at TIMESTAMPTZ NULL,
    trial_ends_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE permissions (
    id UUID PRIMARY KEY,
    code VARCHAR(100) NOT NULL UNIQUE,
    module VARCHAR(50) NOT NULL,
    task_marker VARCHAR(20) NOT NULL
        CHECK (task_marker IN ('Create', 'Receive', 'Verify', 'Approve', 'Pay', 'Reconcile', 'View', 'Configure', 'Export'))
);
SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS permissions CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;
DROP TABLE IF EXISTS platform_audit_logs CASCADE;
DROP TABLE IF EXISTS platform_personal_access_tokens CASCADE;
DROP TABLE IF EXISTS platform_users CASCADE;
DROP TABLE IF EXISTS public_site_contents CASCADE;
DROP TABLE IF EXISTS demo_requests CASCADE;
DROP TABLE IF EXISTS system_holidays CASCADE;
DROP TABLE IF EXISTS plans CASCADE;
SQL);
    }
};

