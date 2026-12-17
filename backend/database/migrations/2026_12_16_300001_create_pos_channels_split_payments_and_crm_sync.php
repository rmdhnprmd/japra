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
-- 1. POS Payment Channels (L2-POSBO-01: map Cash, QRIS, EDC Debit/Credit, Transfer to specific Bank/Clearing COA + MDR%)
CREATE TABLE pos_payment_channels (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE CASCADE,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(120) NOT NULL,
    payment_method VARCHAR(30) NOT NULL
        CHECK (payment_method IN ('CASH', 'QRIS', 'DEBIT_CARD', 'CREDIT_CARD', 'CARD', 'TRANSFER', 'EWALLET')),
    card_type VARCHAR(20) NULL
        CHECK (card_type IS NULL OR card_type IN ('CASH', 'QRIS', 'DEBIT', 'CREDIT', 'TRANSFER', 'EWALLET')),
    clearing_coa_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE CASCADE,
    settlement_coa_id UUID NULL REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    mdr_expense_coa_id UUID NULL REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    mdr_rate_pct NUMERIC(7, 4) NOT NULL DEFAULT 0.0000
        CHECK (mdr_rate_pct >= 0 AND mdr_rate_pct <= 100),
    requires_edc_details BOOLEAN NOT NULL DEFAULT FALSE,
    bank_name VARCHAR(80) NULL,
    terminal_tid VARCHAR(60) NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_pos_payment_channels_scope_code
    ON pos_payment_channels (tenant_id, COALESCE(branch_id, '00000000-0000-0000-0000-000000000000'::uuid), code);
CREATE INDEX idx_pos_payment_channels_active
    ON pos_payment_channels (tenant_id, branch_id, is_active, sort_order);

-- 2. POS Settlement Batches (L2-POSBO-01: Daily EDC/QRIS reconciliation across shifts -> Bank + MDR GL)
CREATE TABLE pos_settlement_batches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_payment_channel_id UUID NOT NULL REFERENCES pos_payment_channels(id) ON DELETE CASCADE,
    settlement_number VARCHAR(60) NOT NULL,
    settlement_date DATE NOT NULL,
    period_from DATE NOT NULL,
    period_to DATE NOT NULL,
    settlement_coa_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE CASCADE,
    gross_zreport_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (gross_zreport_amount >= 0),
    expected_mdr_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (expected_mdr_amount >= 0),
    settled_bank_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (settled_bank_amount >= 0),
    actual_mdr_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (actual_mdr_amount >= 0),
    variance_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'POSTED', 'REJECTED')),
    bank_reference VARCHAR(120) NULL,
    notes TEXT NULL,
    order_payment_count INT NOT NULL DEFAULT 0 CHECK (order_payment_count >= 0),
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    posted_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    posted_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_settlement_batches_number UNIQUE (tenant_id, settlement_number)
);

CREATE INDEX idx_pos_settlement_batches_branch_status
    ON pos_settlement_batches (tenant_id, branch_id, status, settlement_date DESC);

-- 3. Append-Only Split-Tender Order Payments (L2-POS-01 & L2-POS-03)
CREATE TABLE pos_order_payments (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_shift_id UUID NOT NULL REFERENCES pos_shifts(id) ON DELETE CASCADE,
    pos_order_id UUID NOT NULL REFERENCES pos_orders(id) ON DELETE CASCADE,
    pos_payment_channel_id UUID NULL REFERENCES pos_payment_channels(id) ON DELETE SET NULL,
    payment_method VARCHAR(30) NOT NULL
        CHECK (payment_method IN ('CASH', 'QRIS', 'CARD', 'DEBIT_CARD', 'CREDIT_CARD', 'TRANSFER', 'EWALLET')),
    card_type VARCHAR(20) NULL
        CHECK (card_type IS NULL OR card_type IN ('CASH', 'QRIS', 'DEBIT', 'CREDIT', 'TRANSFER', 'EWALLET')),
    amount NUMERIC(19, 4) NOT NULL CHECK (amount >= 0),
    tendered_amount NUMERIC(19, 4) NULL,
    change_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    mdr_rate_pct NUMERIC(7, 4) NOT NULL DEFAULT 0.0000,
    mdr_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_mdr_booked_at_sale BOOLEAN NOT NULL DEFAULT FALSE,
    approval_code VARCHAR(64) NULL,
    rrn VARCHAR(64) NULL,
    last4 VARCHAR(4) NULL,
    reference_code VARCHAR(120) NULL,
    clearing_coa_id UUID NULL REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pos_order_payments_order
    ON pos_order_payments (tenant_id, pos_order_id);
CREATE INDEX idx_pos_order_payments_shift_channel
    ON pos_order_payments (tenant_id, pos_shift_id, pos_payment_channel_id, payment_method);
CREATE INDEX idx_pos_order_payments_channel_created
    ON pos_order_payments (tenant_id, branch_id, pos_payment_channel_id, created_at DESC);

-- 4. Settlement Batch <-> Order Payment Link (keeps pos_order_payments strictly append-only and prevents double settlement)
CREATE TABLE pos_settlement_batch_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    pos_settlement_batch_id UUID NOT NULL REFERENCES pos_settlement_batches(id) ON DELETE CASCADE,
    pos_order_payment_id UUID NOT NULL REFERENCES pos_order_payments(id) ON DELETE CASCADE,
    gross_amount NUMERIC(19, 4) NOT NULL CHECK (gross_amount >= 0),
    expected_mdr_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_settlement_batch_item_payment UNIQUE (tenant_id, pos_order_payment_id)
);

CREATE INDEX idx_pos_settlement_batch_items_batch
    ON pos_settlement_batch_items (tenant_id, pos_settlement_batch_id);

-- 5. Extend pos_orders for CREDIT_CARD and CRM Loyalty / Voucher metadata
ALTER TABLE pos_orders DROP CONSTRAINT IF EXISTS pos_orders_payment_method_check;
ALTER TABLE pos_orders
    ADD CONSTRAINT pos_orders_payment_method_check
    CHECK (payment_method IN ('CASH', 'QRIS', 'CARD', 'DEBIT_CARD', 'CREDIT_CARD', 'TRANSFER', 'EWALLET', 'SPLIT'));

ALTER TABLE pos_orders
    ADD COLUMN IF NOT EXISTS voucher_code VARCHAR(50) NULL,
    ADD COLUMN IF NOT EXISTS voucher_discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS loyalty_points_redeemed INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS loyalty_redeem_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS loyalty_points_earned INT NOT NULL DEFAULT 0;

-- 6. Extend CRM Loyalty Tiers, Append-Only Loyalty Ledger, and B2B Sales Invoices (L2-CRM-01)
ALTER TABLE crm_loyalty_tiers
    ADD COLUMN IF NOT EXISTS points_expiry_days INT NULL
        CHECK (points_expiry_days IS NULL OR points_expiry_days > 0);

ALTER TABLE crm_loyalty_ledger
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

ALTER TABLE crm_loyalty_ledger DROP CONSTRAINT IF EXISTS crm_loyalty_ledger_source_type_check;
ALTER TABLE crm_loyalty_ledger
    ADD CONSTRAINT crm_loyalty_ledger_source_type_check
    CHECK (source_type IN ('POS_ORDER', 'SALES_INVOICE', 'AR_RECEIPT', 'MANUAL', 'PROMO', 'EXPIRY_JOB'));

CREATE INDEX IF NOT EXISTS idx_crm_loyalty_ledger_source
    ON crm_loyalty_ledger (tenant_id, source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_crm_loyalty_ledger_expiry
    ON crm_loyalty_ledger (tenant_id, loyalty_account_id, expires_at)
    WHERE expires_at IS NOT NULL;

ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS voucher_code VARCHAR(50) NULL,
    ADD COLUMN IF NOT EXISTS voucher_discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS loyalty_points_redeemed INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS loyalty_redeem_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS loyalty_points_earned INT NOT NULL DEFAULT 0;

-- 7. FORCE ROW LEVEL SECURITY + tenant_isolation_policy on all new tables
ALTER TABLE pos_payment_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_payment_channels FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON pos_payment_channels
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE pos_settlement_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_settlement_batches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON pos_settlement_batches
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE pos_order_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_order_payments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON pos_order_payments
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE pos_settlement_batch_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_settlement_batch_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON pos_settlement_batch_items
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 8. Immutability Triggers on Append-Only Ledgers (pos_order_payments, crm_loyalty_ledger)
DROP TRIGGER IF EXISTS trg_immutable_pos_order_payments ON pos_order_payments;
CREATE TRIGGER trg_immutable_pos_order_payments
    BEFORE UPDATE OR DELETE ON pos_order_payments
    FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();

DROP TRIGGER IF EXISTS trg_no_truncate_pos_order_payments ON pos_order_payments;
CREATE TRIGGER trg_no_truncate_pos_order_payments
    BEFORE TRUNCATE ON pos_order_payments
    FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();

DROP TRIGGER IF EXISTS trg_immutable_crm_loyalty_ledger ON crm_loyalty_ledger;
CREATE TRIGGER trg_immutable_crm_loyalty_ledger
    BEFORE UPDATE OR DELETE ON crm_loyalty_ledger
    FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();

DROP TRIGGER IF EXISTS trg_no_truncate_crm_loyalty_ledger ON crm_loyalty_ledger;
CREATE TRIGGER trg_no_truncate_crm_loyalty_ledger
    BEFORE TRUNCATE ON crm_loyalty_ledger
    FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();

-- 9. Least-Privilege Grants across 9 PostgreSQL roles
GRANT SELECT, INSERT, UPDATE, DELETE ON
    pos_payment_channels,
    pos_settlement_batches,
    pos_settlement_batch_items
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

GRANT SELECT, INSERT ON pos_order_payments TO app_runtime;
GRANT SELECT, DELETE ON pos_order_payments TO app_compliance_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON pos_order_payments TO app_super_admin, japra_owner;

REVOKE UPDATE, DELETE ON crm_loyalty_ledger FROM app_runtime;
GRANT SELECT, INSERT ON crm_loyalty_ledger TO app_runtime;
GRANT SELECT, DELETE ON crm_loyalty_ledger TO app_compliance_worker;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TRIGGER IF EXISTS trg_no_truncate_crm_loyalty_ledger ON crm_loyalty_ledger;
DROP TRIGGER IF EXISTS trg_immutable_crm_loyalty_ledger ON crm_loyalty_ledger;
DROP TRIGGER IF EXISTS trg_no_truncate_pos_order_payments ON pos_order_payments;
DROP TRIGGER IF EXISTS trg_immutable_pos_order_payments ON pos_order_payments;

GRANT SELECT, INSERT, UPDATE, DELETE ON crm_loyalty_ledger TO app_runtime;

ALTER TABLE sales_invoices
    DROP COLUMN IF EXISTS loyalty_points_earned,
    DROP COLUMN IF EXISTS loyalty_redeem_amount,
    DROP COLUMN IF EXISTS loyalty_points_redeemed,
    DROP COLUMN IF EXISTS voucher_discount_amount,
    DROP COLUMN IF EXISTS voucher_code;

DROP INDEX IF EXISTS idx_crm_loyalty_ledger_expiry;
DROP INDEX IF EXISTS idx_crm_loyalty_ledger_source;

ALTER TABLE crm_loyalty_ledger DROP CONSTRAINT IF EXISTS crm_loyalty_ledger_source_type_check;
ALTER TABLE crm_loyalty_ledger
    ADD CONSTRAINT crm_loyalty_ledger_source_type_check
    CHECK (source_type IN ('POS_ORDER', 'SALES_INVOICE', 'MANUAL', 'PROMO'));

ALTER TABLE crm_loyalty_ledger
    DROP COLUMN IF EXISTS expires_at;

ALTER TABLE crm_loyalty_tiers
    DROP COLUMN IF EXISTS points_expiry_days;

ALTER TABLE pos_orders
    DROP COLUMN IF EXISTS loyalty_points_earned,
    DROP COLUMN IF EXISTS loyalty_redeem_amount,
    DROP COLUMN IF EXISTS loyalty_points_redeemed,
    DROP COLUMN IF EXISTS voucher_discount_amount,
    DROP COLUMN IF EXISTS voucher_code;

ALTER TABLE pos_orders DROP CONSTRAINT IF EXISTS pos_orders_payment_method_check;
ALTER TABLE pos_orders
    ADD CONSTRAINT pos_orders_payment_method_check
    CHECK (payment_method IN ('CASH', 'QRIS', 'CARD', 'DEBIT_CARD', 'TRANSFER', 'EWALLET', 'SPLIT'));

DROP TABLE IF EXISTS pos_settlement_batch_items CASCADE;
DROP TABLE IF EXISTS pos_order_payments CASCADE;
DROP TABLE IF EXISTS pos_settlement_batches CASCADE;
DROP TABLE IF EXISTS pos_payment_channels CASCADE;
SQL);
    }
};
