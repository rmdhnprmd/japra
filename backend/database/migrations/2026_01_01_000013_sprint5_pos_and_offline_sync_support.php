<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP Sprint 5 migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
-- 1. PBKDF2 (>= 600,000 iterations) offline POS PIN verifiers & rotation tracking on users
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS pos_pin_pbkdf2_hash VARCHAR(128) NULL,
    ADD COLUMN IF NOT EXISTS pos_pin_pbkdf2_salt VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS pos_pin_pbkdf2_iterations INT NOT NULL DEFAULT 600000,
    ADD COLUMN IF NOT EXISTS pos_pin_rotated_at TIMESTAMPTZ NULL;

-- 2. Extend pos_devices for pairing tokens, signed offline quota leases, and decommission audit
ALTER TABLE pos_devices
    ADD COLUMN IF NOT EXISTS device_token_hash VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS paired_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS active_cashier_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS decommissioned_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS decommissioned_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS decommission_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS expected_unreconciled_cash NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS offline_lease_issued_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS offline_lease_expires_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS offline_lease_max_shifts SMALLINT NOT NULL DEFAULT 8,
    ADD COLUMN IF NOT EXISTS offline_lease_signature TEXT NULL,
    ADD COLUMN IF NOT EXISTS verifiers_version INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_devices_tenant_token_hash
    ON pos_devices (tenant_id, device_token_hash)
    WHERE device_token_hash IS NOT NULL;

-- 3. Extend pos_shifts for Cover Shift 12h expiry, cash variance resolution, & offline handoff
ALTER TABLE pos_shifts
    ADD COLUMN IF NOT EXISTS shift_number VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS cover_shift_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS cover_shift_expires_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS variance_resolution VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS variance_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS shortage_claim_id UUID NULL REFERENCES employee_shortage_claims(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS closed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS close_notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS offline_closed BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE pos_shifts DROP CONSTRAINT IF EXISTS pos_shifts_variance_resolution_check;
ALTER TABLE pos_shifts ADD CONSTRAINT pos_shifts_variance_resolution_check
    CHECK (variance_resolution IS NULL OR variance_resolution IN ('EXPENSE_OR_OVERAGE', 'STAFF_RECEIVABLE'));

CREATE INDEX IF NOT EXISTS idx_pos_shifts_tenant_branch_status
    ON pos_shifts (tenant_id, branch_id, status, opened_at DESC);

-- 4. Append-only idempotency & audit links on pos_shift_events, pos_orders, pos_order_lines
ALTER TABLE pos_shift_events
    ADD COLUMN IF NOT EXISTS client_generated_uuid UUID NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_shift_events_client_uuid
    ON pos_shift_events (tenant_id, client_generated_uuid)
    WHERE client_generated_uuid IS NOT NULL;

ALTER TABLE pos_orders
    ADD COLUMN IF NOT EXISTS cashier_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS customer_id UUID NULL REFERENCES customers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS journal_entry_id UUID NULL,
    ADD COLUMN IF NOT EXISTS synced_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_pos_orders_tenant_branch_shift
    ON pos_orders (tenant_id, branch_id, pos_shift_id, transaction_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_pos_orders_aborted_qris
    ON pos_orders (tenant_id, aborted_qris_intent_id)
    WHERE aborted_qris_intent_id IS NOT NULL;

ALTER TABLE pos_order_lines
    ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000;

-- 5. Immutable Same-Shift Void documents (append-only; pos_orders remains immutable)
CREATE TABLE pos_voids (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_shift_id UUID NOT NULL REFERENCES pos_shifts(id) ON DELETE CASCADE,
    pos_order_id UUID NOT NULL REFERENCES pos_orders(id) ON DELETE CASCADE,
    client_generated_uuid UUID NULL,
    void_number VARCHAR(60) NOT NULL,
    voided_amount NUMERIC(19, 4) NOT NULL CHECK (voided_amount >= 0),
    tax_reversal_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    reason TEXT NOT NULL,
    requested_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    authorized_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    used_offline_pin BOOLEAN NOT NULL DEFAULT FALSE,
    was_revoked_pin BOOLEAN NOT NULL DEFAULT FALSE,
    reversal_journal_entry_id UUID NULL,
    voided_at TIMESTAMPTZ NOT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_voids_order UNIQUE (tenant_id, pos_order_id),
    CONSTRAINT uq_pos_voids_number UNIQUE (tenant_id, void_number)
);

CREATE UNIQUE INDEX uq_pos_voids_client_uuid
    ON pos_voids (tenant_id, client_generated_uuid)
    WHERE client_generated_uuid IS NOT NULL;

CREATE INDEX idx_pos_voids_shift ON pos_voids (tenant_id, pos_shift_id);

-- 6. Cross-Shift POS Refunds & Return Lines (Tech 10 §4 + PRD 04)
CREATE TABLE pos_refunds (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_order_id UUID NOT NULL REFERENCES pos_orders(id) ON DELETE CASCADE,
    refund_number VARCHAR(60) NOT NULL,
    stock_condition VARCHAR(30) NOT NULL
        CHECK (stock_condition IN ('AVAILABLE_STOCK', 'DAMAGED_QUARANTINE', 'MIXED')),
    refund_method VARCHAR(30) NOT NULL
        CHECK (refund_method IN ('CASH', 'XENDIT_REFUND', 'BANK_TRANSFER')),
    refund_amount NUMERIC(19, 4) NOT NULL CHECK (refund_amount > 0),
    tax_reversal_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'PROCESSED', 'REJECTED')),
    reason TEXT NOT NULL,
    requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    reversal_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    xendit_refund_id VARCHAR(120) NULL,
    processed_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_refunds_number UNIQUE (tenant_id, refund_number)
);

CREATE INDEX idx_pos_refunds_branch_status ON pos_refunds (tenant_id, branch_id, status, created_at DESC);

CREATE TABLE pos_refund_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    pos_refund_id UUID NOT NULL REFERENCES pos_refunds(id) ON DELETE CASCADE,
    pos_order_line_id UUID NOT NULL REFERENCES pos_order_lines(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    return_condition VARCHAR(30) NOT NULL
        CHECK (return_condition IN ('AVAILABLE_STOCK', 'DAMAGED_QUARANTINE')),
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    base_qty NUMERIC(19, 4) NOT NULL CHECK (base_qty > 0),
    unit_price_snapshot NUMERIC(19, 4) NOT NULL,
    tax_rate_snapshot NUMERIC(6, 4) NOT NULL DEFAULT 0.0000,
    line_total NUMERIC(19, 4) NOT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_pos_refund_lines_refund ON pos_refund_lines (tenant_id, pos_refund_id);

-- 7. Sync Resolution, Quarantine, Anomaly Audits, Concurrent Opname, & Payment Transactions support
ALTER TABLE pos_sync_inbox
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE pos_sync_failed_items
    ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS suspense_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS stock_opname_id UUID NULL REFERENCES stock_opnames(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE quarantined_offline_batches
    ADD COLUMN IF NOT EXISTS receipt_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reconciliation_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE pos_quarantined_items
    ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE pos_order_anomaly_audits
    ADD COLUMN IF NOT EXISTS pos_shift_id UUID NULL REFERENCES pos_shifts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS cashier_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS shortage_claim_id UUID NULL REFERENCES employee_shortage_claims(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE opname_concurrent_offline_reviews
    ADD COLUMN IF NOT EXISTS approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE payment_transactions
    ADD COLUMN IF NOT EXISTS device_id UUID NULL,
    ADD COLUMN IF NOT EXISTS qr_string TEXT NULL,
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS pos_order_id UUID NULL REFERENCES pos_orders(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS conflict_detected BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_payment_transactions_intent_status
    ON payment_transactions (tenant_id, reference_type, reference_id, status);
SQL);

        $newTenantTables = [
            'pos_voids',
            'pos_refunds',
            'pos_refund_lines',
        ];

        foreach ($newTenantTables as $table) {
            DB::unprepared(<<<SQL
ALTER TABLE {$table} ENABLE ROW LEVEL SECURITY;
ALTER TABLE {$table} FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON {$table};
CREATE POLICY tenant_isolation_policy ON {$table}
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
SQL);
        }

        DB::unprepared(<<<'SQL'
-- Immutability triggers on pos_voids (append-only)
DROP TRIGGER IF EXISTS trg_immutable_pos_voids ON pos_voids;
CREATE TRIGGER trg_immutable_pos_voids
    BEFORE UPDATE OR DELETE ON pos_voids
    FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();

DROP TRIGGER IF EXISTS trg_no_truncate_pos_voids ON pos_voids;
CREATE TRIGGER trg_no_truncate_pos_voids
    BEFORE TRUNCATE ON pos_voids
    FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();

-- Least-privilege grants
GRANT SELECT, INSERT ON pos_voids TO app_runtime;
GRANT SELECT, DELETE ON pos_voids TO app_compliance_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON pos_voids TO app_super_admin;

GRANT SELECT, INSERT, UPDATE, DELETE ON pos_refunds, pos_refund_lines TO app_runtime, app_super_admin;
GRANT SELECT, DELETE ON pos_refunds, pos_refund_lines TO app_compliance_worker;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS pos_refund_lines CASCADE;
DROP TABLE IF EXISTS pos_refunds CASCADE;
DROP TABLE IF EXISTS pos_voids CASCADE;

DROP INDEX IF EXISTS idx_payment_transactions_intent_status;
ALTER TABLE payment_transactions
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS conflict_detected,
    DROP COLUMN IF EXISTS pos_order_id,
    DROP COLUMN IF EXISTS expires_at,
    DROP COLUMN IF EXISTS qr_string,
    DROP COLUMN IF EXISTS device_id;

ALTER TABLE opname_concurrent_offline_reviews
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS approval_item_id;

ALTER TABLE pos_order_anomaly_audits
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS details,
    DROP COLUMN IF EXISTS approval_item_id,
    DROP COLUMN IF EXISTS shortage_claim_id,
    DROP COLUMN IF EXISTS cashier_user_id,
    DROP COLUMN IF EXISTS pos_shift_id;

ALTER TABLE pos_quarantined_items
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS payload;

ALTER TABLE quarantined_offline_batches
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS reconciliation_journal_entry_id,
    DROP COLUMN IF EXISTS approval_item_id,
    DROP COLUMN IF EXISTS total_amount,
    DROP COLUMN IF EXISTS receipt_count;

ALTER TABLE pos_sync_failed_items
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS stock_opname_id,
    DROP COLUMN IF EXISTS suspense_journal_entry_id,
    DROP COLUMN IF EXISTS approval_item_id,
    DROP COLUMN IF EXISTS payload;

ALTER TABLE pos_sync_inbox DROP COLUMN IF EXISTS is_sample_data;

ALTER TABLE pos_order_lines DROP COLUMN IF EXISTS discount_amount;

DROP INDEX IF EXISTS idx_pos_orders_aborted_qris;
DROP INDEX IF EXISTS idx_pos_orders_tenant_branch_shift;
ALTER TABLE pos_orders
    DROP COLUMN IF EXISTS synced_at,
    DROP COLUMN IF EXISTS journal_entry_id,
    DROP COLUMN IF EXISTS customer_id,
    DROP COLUMN IF EXISTS cashier_user_id;

DROP INDEX IF EXISTS uq_pos_shift_events_client_uuid;
ALTER TABLE pos_shift_events DROP COLUMN IF EXISTS client_generated_uuid;

DROP INDEX IF EXISTS idx_pos_shifts_tenant_branch_status;
ALTER TABLE pos_shifts DROP CONSTRAINT IF EXISTS pos_shifts_variance_resolution_check;
ALTER TABLE pos_shifts
    DROP COLUMN IF EXISTS updated_at,
    DROP COLUMN IF EXISTS created_at,
    DROP COLUMN IF EXISTS offline_closed,
    DROP COLUMN IF EXISTS close_notes,
    DROP COLUMN IF EXISTS closed_by,
    DROP COLUMN IF EXISTS approval_item_id,
    DROP COLUMN IF EXISTS shortage_claim_id,
    DROP COLUMN IF EXISTS variance_journal_entry_id,
    DROP COLUMN IF EXISTS variance_resolution,
    DROP COLUMN IF EXISTS cover_shift_expires_at,
    DROP COLUMN IF EXISTS cover_shift_reason,
    DROP COLUMN IF EXISTS shift_number;

DROP INDEX IF EXISTS uq_pos_devices_tenant_token_hash;
ALTER TABLE pos_devices
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS verifiers_version,
    DROP COLUMN IF EXISTS offline_lease_signature,
    DROP COLUMN IF EXISTS offline_lease_max_shifts,
    DROP COLUMN IF EXISTS offline_lease_expires_at,
    DROP COLUMN IF EXISTS offline_lease_issued_at,
    DROP COLUMN IF EXISTS expected_unreconciled_cash,
    DROP COLUMN IF EXISTS decommission_reason,
    DROP COLUMN IF EXISTS decommissioned_at,
    DROP COLUMN IF EXISTS decommissioned_by,
    DROP COLUMN IF EXISTS active_cashier_user_id,
    DROP COLUMN IF EXISTS paired_by,
    DROP COLUMN IF EXISTS device_token_hash;

ALTER TABLE users
    DROP COLUMN IF EXISTS pos_pin_rotated_at,
    DROP COLUMN IF EXISTS pos_pin_pbkdf2_iterations,
    DROP COLUMN IF EXISTS pos_pin_pbkdf2_salt,
    DROP COLUMN IF EXISTS pos_pin_pbkdf2_hash;
SQL);
    }
};
