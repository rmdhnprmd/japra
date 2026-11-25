<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
-- Organization, Users, Auth Support, RBAC, Approvals, & Work Calendars

CREATE TABLE business_units (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    unit_type VARCHAR(20) NOT NULL CHECK (unit_type IN ('RETAIL', 'SERVICES', 'MANUFACTURING', 'AGENCY')),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE branches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    business_unit_id UUID NOT NULL REFERENCES business_units(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(150) NOT NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
    tax_scheme VARCHAR(20) NOT NULL DEFAULT 'PPN' CHECK (tax_scheme IN ('NONE', 'PPN', 'PB1')),
    service_charge_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.0000,
    is_tax_inclusive BOOLEAN NOT NULL DEFAULT FALSE,
    active_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
    offline_sales_limit_hours SMALLINT NOT NULL DEFAULT 72 CHECK (offline_sales_limit_hours BETWEEN 1 AND 72),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_branches_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE users (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NULL,
    username VARCHAR(80) NULL,
    staff_id VARCHAR(60) NULL,
    pseudonym_id CHAR(64) NULL,
    password_hash VARCHAR(255) NOT NULL,
    online_pin_hash VARCHAR(255) NULL,
    pos_pin_hash VARCHAR(255) NULL,
    pin_verifiers_version INT NOT NULL DEFAULT 1,
    is_mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    force_change_credentials BOOLEAN NOT NULL DEFAULT FALSE,
    has_export_permission BOOLEAN NOT NULL DEFAULT FALSE,
    acting_as_bm_branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    context_version INT NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('INVITED', 'ACTIVE', 'DEACTIVATED')),
    remember_token VARCHAR(100) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 1 Email = 1 Tenant global uniqueness + per-tenant non-email staff uniqueness (Tech 04 §2)
CREATE UNIQUE INDEX uq_users_email_active
    ON users (LOWER(email))
    WHERE email IS NOT NULL;

CREATE UNIQUE INDEX uq_users_tenant_staff_id
    ON users (tenant_id, LOWER(staff_id))
    WHERE staff_id IS NOT NULL;

CREATE UNIQUE INDEX uq_users_tenant_username
    ON users (tenant_id, LOWER(username))
    WHERE username IS NOT NULL;

CREATE TABLE password_reset_tokens (
    email VARCHAR(255) PRIMARY KEY,
    token VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NULL
);

CREATE TABLE sessions (
    id VARCHAR(255) PRIMARY KEY,
    user_id UUID NULL,
    ip_address VARCHAR(45) NULL,
    user_agent TEXT NULL,
    payload TEXT NOT NULL,
    last_activity INT NOT NULL
);
CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_sessions_last_activity ON sessions (last_activity);

CREATE TABLE personal_access_tokens (
    id BIGSERIAL PRIMARY KEY,
    tokenable_type VARCHAR(255) NOT NULL,
    tokenable_id UUID NOT NULL,
    name TEXT NOT NULL,
    token VARCHAR(64) NOT NULL UNIQUE,
    abilities TEXT NULL,
    last_used_at TIMESTAMPTZ NULL,
    expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NULL,
    updated_at TIMESTAMPTZ NULL
);
CREATE INDEX idx_personal_access_tokens_tokenable ON personal_access_tokens (tokenable_type, tokenable_id);

CREATE TABLE roles (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(60) NOT NULL,
    name VARCHAR(100) NOT NULL,
    is_built_in BOOLEAN NOT NULL DEFAULT FALSE,
    base_built_in_code VARCHAR(60) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_roles_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE role_permission (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE role_user (
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE deputy_assignments (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    delegator_admin_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deputy_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    grant_payroll_final BOOLEAN NOT NULL DEFAULT FALSE,
    grant_bank_settlement BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('SCHEDULED', 'ACTIVE', 'REVOKED', 'EXPIRED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE approval_rules (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    transaction_type VARCHAR(50) NOT NULL,
    manager_limit NUMERIC(19, 4) NOT NULL DEFAULT 10000000.0000,
    hard_cap NUMERIC(19, 4) NOT NULL DEFAULT 50000000.0000,
    branch_sla_business_days SMALLINT NOT NULL DEFAULT 1,
    ta_sla_business_days SMALLINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_approval_rules_tenant_tx UNIQUE (tenant_id, transaction_type)
);

CREATE TABLE approval_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    subject_type VARCHAR(50) NOT NULL,
    subject_id UUID NOT NULL,
    maker_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tier_level SMALLINT NOT NULL DEFAULT 1 CHECK (tier_level IN (1, 2)),
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'REQUEST_CHANGES', 'ESCALATED', 'CANCELLED')),
    rule_code VARCHAR(60) NULL,
    resubmit_count SMALLINT NOT NULL DEFAULT 0,
    version INT NOT NULL DEFAULT 1,
    first_submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sla_due_at TIMESTAMPTZ NOT NULL,
    sla_paused_at TIMESTAMPTZ NULL,
    decided_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ NULL,
    decision_notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE work_calendars (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    working_days SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5}',
    workday_start TIME NOT NULL DEFAULT '08:00:00',
    workday_end TIME NOT NULL DEFAULT '17:00:00',
    CONSTRAINT uq_work_calendars_tenant UNIQUE (tenant_id)
);

CREATE TABLE tenant_holidays (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    holiday_date DATE NOT NULL,
    name VARCHAR(150) NOT NULL,
    CONSTRAINT uq_tenant_holidays_date UNIQUE (tenant_id, holiday_date)
);
SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS tenant_holidays CASCADE;
DROP TABLE IF EXISTS work_calendars CASCADE;
DROP TABLE IF EXISTS approval_items CASCADE;
DROP TABLE IF EXISTS approval_rules CASCADE;
DROP TABLE IF EXISTS deputy_assignments CASCADE;
DROP TABLE IF EXISTS role_user CASCADE;
DROP TABLE IF EXISTS role_permission CASCADE;
DROP TABLE IF EXISTS roles CASCADE;
DROP TABLE IF EXISTS personal_access_tokens CASCADE;
DROP TABLE IF EXISTS sessions CASCADE;
DROP TABLE IF EXISTS password_reset_tokens CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS branches CASCADE;
DROP TABLE IF EXISTS business_units CASCADE;
SQL);
    }
};

