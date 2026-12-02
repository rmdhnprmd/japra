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
-- 0. Ensure MULTI_CURRENCY exists in platform_modules catalog
INSERT INTO platform_modules (id, code, name, category, description, monthly_price, eligible_tiers, is_active)
VALUES (
    '01950000-0000-7000-8000-000000000704',
    'MULTI_CURRENCY',
    'Multi-Currency & Inter-branch Consolidation',
    'CORE_ADDON',
    'Foreign currency exchange rates, realized and unrealized FX gain/loss journal posting, and inter-branch financial consolidation.',
    350000.0000,
    '["BUSINESS", "ENTERPRISE", "CUSTOM"]'::jsonb,
    TRUE
)
ON CONFLICT (code) DO NOTHING;

-- 1. Optional FX metadata columns on core finance documents
ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(19, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS base_currency_total NUMERIC(19, 4) NULL;

ALTER TABLE supplier_bills
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(19, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS base_currency_total NUMERIC(19, 4) NULL;

ALTER TABLE journal_entries
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(19, 6) NOT NULL DEFAULT 1.000000;

-- 2. Tenant Currencies (ISO-4217 configuration per tenant)
CREATE TABLE tenant_currencies (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    currency_code VARCHAR(3) NOT NULL,
    name VARCHAR(80) NOT NULL,
    symbol VARCHAR(12) NOT NULL DEFAULT '',
    decimal_places SMALLINT NOT NULL DEFAULT 2 CHECK (decimal_places >= 0 AND decimal_places <= 4),
    is_base BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tenant_currency_code UNIQUE (tenant_id, currency_code)
);
CREATE INDEX idx_tenant_currencies_active ON tenant_currencies (tenant_id, is_active, currency_code);

-- 3. Exchange Rates (effective dated rates, e.g. USD -> IDR)
CREATE TABLE exchange_rates (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    from_currency VARCHAR(3) NOT NULL,
    to_currency VARCHAR(3) NOT NULL DEFAULT 'IDR',
    rate NUMERIC(19, 6) NOT NULL CHECK (rate > 0),
    effective_date DATE NOT NULL,
    source VARCHAR(24) NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'BI_JISDOR', 'API')),
    notes VARCHAR(255) NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exchange_rate_pair_date UNIQUE (tenant_id, from_currency, to_currency, effective_date)
);
CREATE INDEX idx_exchange_rates_lookup ON exchange_rates (tenant_id, from_currency, to_currency, effective_date DESC);

-- 4. Foreign-Currency AR/AP Exposure & Realized FX Settlement Ledger
CREATE TABLE fx_transactions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    direction VARCHAR(8) NOT NULL CHECK (direction IN ('AR', 'AP')),
    reference_type VARCHAR(30) NOT NULL DEFAULT 'MANUAL',
    reference_code VARCHAR(80) NOT NULL,
    reference_id UUID NULL,
    counterparty_name VARCHAR(160) NULL,
    currency_code VARCHAR(3) NOT NULL,
    foreign_amount NUMERIC(19, 4) NOT NULL CHECK (foreign_amount > 0),
    booking_rate NUMERIC(19, 6) NOT NULL CHECK (booking_rate > 0),
    booking_base_amount NUMERIC(19, 4) NOT NULL,
    booking_date DATE NOT NULL,
    settlement_rate NUMERIC(19, 6) NULL CHECK (settlement_rate IS NULL OR settlement_rate > 0),
    settlement_base_amount NUMERIC(19, 4) NULL,
    settled_at TIMESTAMPTZ NULL,
    realized_gain_loss_idr NUMERIC(19, 4) NULL,
    settlement_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SETTLED', 'CANCELLED')),
    notes VARCHAR(500) NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_fx_transactions_open ON fx_transactions (tenant_id, branch_id, currency_code, status, booking_date DESC);

-- 5. Period-End Unrealized FX Revaluation Runs
CREATE TABLE fx_revaluation_runs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    as_of_date DATE NOT NULL,
    currency_code VARCHAR(3) NOT NULL,
    closing_rate NUMERIC(19, 6) NOT NULL CHECK (closing_rate > 0),
    open_positions_count INTEGER NOT NULL DEFAULT 0 CHECK (open_positions_count >= 0),
    open_foreign_net NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    unrealized_gain_loss_idr NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    notes VARCHAR(500) NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_fx_revaluation_runs_date ON fx_revaluation_runs (tenant_id, branch_id, as_of_date DESC, currency_code);

-- 6. FORCE ROW LEVEL SECURITY + tenant_isolation_policy
ALTER TABLE tenant_currencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_currencies FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON tenant_currencies
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE exchange_rates FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON exchange_rates
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE fx_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE fx_transactions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON fx_transactions
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE fx_revaluation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE fx_revaluation_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON fx_revaluation_runs
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 7. Role Grants (app_runtime, app_compliance_worker, app_super_admin, japra_owner)
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_currencies, exchange_rates, fx_transactions, fx_revaluation_runs
    TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS fx_revaluation_runs CASCADE;
DROP TABLE IF EXISTS fx_transactions CASCADE;
DROP TABLE IF EXISTS exchange_rates CASCADE;
DROP TABLE IF EXISTS tenant_currencies CASCADE;

ALTER TABLE journal_entries
    DROP COLUMN IF EXISTS currency_code,
    DROP COLUMN IF EXISTS exchange_rate;

ALTER TABLE supplier_bills
    DROP COLUMN IF EXISTS currency_code,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS base_currency_total;

ALTER TABLE sales_invoices
    DROP COLUMN IF EXISTS currency_code,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS base_currency_total;
SQL);
    }
};
