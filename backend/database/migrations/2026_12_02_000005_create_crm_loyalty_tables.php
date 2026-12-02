<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
-- 0. Ensure CRM exists in platform_modules catalog
INSERT INTO platform_modules (id, code, name, category, description, monthly_price, eligible_tiers, is_active)
VALUES (
    '01950000-0000-7000-8000-000000000702',
    'CRM',
    'CRM & Loyalty',
    'CORE_ADDON',
    'Customer loyalty tiers, point earn/redeem ledger with PSAK 72 deferred liability journal, voucher/promo engine, and retention activity tracking.',
    250000.0000,
    '["BUSINESS", "ENTERPRISE", "CUSTOM"]'::jsonb,
    TRUE
)
ON CONFLICT (code) DO NOTHING;

-- 1. Loyalty Tiers
CREATE TABLE crm_loyalty_tiers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(100) NOT NULL,
    min_lifetime_spend NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (min_lifetime_spend >= 0),
    min_points INT NOT NULL DEFAULT 0 CHECK (min_points >= 0),
    earn_rate_per_10k NUMERIC(10, 4) NOT NULL DEFAULT 1.0000 CHECK (earn_rate_per_10k >= 0),
    point_value_idr NUMERIC(19, 4) NOT NULL DEFAULT 100.0000 CHECK (point_value_idr >= 0),
    discount_pct NUMERIC(7, 4) NOT NULL DEFAULT 0.0000 CHECK (discount_pct >= 0 AND discount_pct <= 100),
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_crm_loyalty_tier_code UNIQUE (tenant_id, code)
);
CREATE INDEX idx_crm_loyalty_tiers_tenant_order ON crm_loyalty_tiers (tenant_id, sort_order, min_lifetime_spend);

-- 2. Customer Loyalty Accounts
CREATE TABLE crm_loyalty_accounts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    tier_id UUID NULL REFERENCES crm_loyalty_tiers(id) ON DELETE SET NULL,
    points_balance INT NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
    lifetime_points_earned INT NOT NULL DEFAULT 0 CHECK (lifetime_points_earned >= 0),
    lifetime_points_redeemed INT NOT NULL DEFAULT 0 CHECK (lifetime_points_redeemed >= 0),
    lifetime_spend NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (lifetime_spend >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN')),
    last_activity_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_crm_loyalty_account_customer UNIQUE (tenant_id, customer_id)
);
CREATE INDEX idx_crm_loyalty_accounts_tenant_tier ON crm_loyalty_accounts (tenant_id, tier_id, points_balance DESC);

-- 3. Loyalty Points Ledger (append-only audit trail)
CREATE TABLE crm_loyalty_ledger (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    loyalty_account_id UUID NOT NULL REFERENCES crm_loyalty_accounts(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    entry_type VARCHAR(20) NOT NULL CHECK (entry_type IN ('EARN', 'REDEEM', 'ADJUST_ADD', 'ADJUST_DEDUCT', 'EXPIRE')),
    points_delta INT NOT NULL,
    balance_after INT NOT NULL CHECK (balance_after >= 0),
    monetary_value NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (monetary_value >= 0),
    source_type VARCHAR(30) NOT NULL DEFAULT 'MANUAL' CHECK (source_type IN ('POS_ORDER', 'SALES_INVOICE', 'MANUAL', 'PROMO')),
    source_id UUID NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    notes VARCHAR(500) NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_crm_loyalty_ledger_account ON crm_loyalty_ledger (tenant_id, loyalty_account_id, created_at DESC);
CREATE INDEX idx_crm_loyalty_ledger_customer ON crm_loyalty_ledger (tenant_id, customer_id, created_at DESC);

-- 4. Vouchers & Promo Rules
CREATE TABLE crm_vouchers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('PERCENTAGE', 'FIXED_AMOUNT')),
    discount_value NUMERIC(19, 4) NOT NULL CHECK (discount_value > 0),
    min_order_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (min_order_amount >= 0),
    max_discount_amount NUMERIC(19, 4) NULL CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0),
    usage_limit_total INT NULL CHECK (usage_limit_total IS NULL OR usage_limit_total > 0),
    usage_limit_per_customer INT NULL CHECK (usage_limit_per_customer IS NULL OR usage_limit_per_customer > 0),
    used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    min_tier_id UUID NULL REFERENCES crm_loyalty_tiers(id) ON DELETE SET NULL,
    starts_at TIMESTAMPTZ NULL,
    ends_at TIMESTAMPTZ NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_crm_voucher_code UNIQUE (tenant_id, code)
);
CREATE INDEX idx_crm_vouchers_tenant_active ON crm_vouchers (tenant_id, is_active, starts_at, ends_at);

-- 5. Voucher Redemptions
CREATE TABLE crm_voucher_redemptions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    voucher_id UUID NOT NULL REFERENCES crm_vouchers(id) ON DELETE CASCADE,
    customer_id UUID NULL REFERENCES customers(id) ON DELETE SET NULL,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    source_type VARCHAR(30) NOT NULL DEFAULT 'POS_ORDER' CHECK (source_type IN ('POS_ORDER', 'SALES_INVOICE', 'MANUAL')),
    source_id UUID NULL,
    order_amount NUMERIC(19, 4) NOT NULL CHECK (order_amount >= 0),
    discount_applied NUMERIC(19, 4) NOT NULL CHECK (discount_applied >= 0),
    redeemed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    redeemed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_crm_voucher_redemptions_voucher ON crm_voucher_redemptions (tenant_id, voucher_id, customer_id);

-- 6. Customer Activity & Retention Log
CREATE TABLE crm_customer_activities (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    activity_type VARCHAR(30) NOT NULL CHECK (activity_type IN ('CALL', 'MEETING', 'EMAIL', 'WHATSAPP', 'FOLLOW_UP', 'RETENTION_NOTE')),
    subject VARCHAR(180) NOT NULL,
    notes TEXT NULL,
    outcome VARCHAR(120) NULL,
    next_follow_up_at TIMESTAMPTZ NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_crm_customer_activities_customer ON crm_customer_activities (tenant_id, customer_id, created_at DESC);
CREATE INDEX idx_crm_customer_activities_followup ON crm_customer_activities (tenant_id, next_follow_up_at);

-- 7. FORCE ROW LEVEL SECURITY + tenant_isolation_policy
ALTER TABLE crm_loyalty_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_loyalty_tiers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON crm_loyalty_tiers
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE crm_loyalty_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_loyalty_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON crm_loyalty_accounts
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE crm_loyalty_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_loyalty_ledger FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON crm_loyalty_ledger
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE crm_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_vouchers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON crm_vouchers
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE crm_voucher_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_voucher_redemptions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON crm_voucher_redemptions
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE crm_customer_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_customer_activities FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON crm_customer_activities
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 8. Least-Privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
    crm_loyalty_tiers,
    crm_loyalty_accounts,
    crm_loyalty_ledger,
    crm_vouchers,
    crm_voucher_redemptions,
    crm_customer_activities
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS crm_customer_activities CASCADE;
DROP TABLE IF EXISTS crm_voucher_redemptions CASCADE;
DROP TABLE IF EXISTS crm_vouchers CASCADE;
DROP TABLE IF EXISTS crm_loyalty_ledger CASCADE;
DROP TABLE IF EXISTS crm_loyalty_accounts CASCADE;
DROP TABLE IF EXISTS crm_loyalty_tiers CASCADE;
SQL);
    }
};
