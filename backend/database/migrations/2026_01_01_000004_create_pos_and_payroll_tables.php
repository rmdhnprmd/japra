<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
-- POS Devices, Offline Sync Inbox, Quarantine, Anomalies, Payroll Batches, & Claims

CREATE TABLE pos_devices (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_name VARCHAR(100) NOT NULL,
    device_fingerprint VARCHAR(255) NOT NULL,
    device_public_key TEXT NOT NULL,
    public_key_thumbprint VARCHAR(128) NOT NULL,
    is_sandbox BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'DECOMMISSIONED', 'SUSPENDED')),
    last_shift_status VARCHAR(20) NULL
        CHECK (last_shift_status IN ('OPEN', 'CLOSED', 'EXCEPTION_RAISED', 'FORCE_CLOSED')),
    pending_queue_count INT NOT NULL DEFAULT 0,
    oldest_unsynced_tx_at TIMESTAMPTZ NULL,
    last_synced_at TIMESTAMPTZ NULL,
    token_expires_at TIMESTAMPTZ NOT NULL,
    eoek_hash VARCHAR(255) NOT NULL,
    eoek_last4 CHAR(4) NULL,
    eoek_version INT NOT NULL DEFAULT 1,
    eoek_rotated_at TIMESTAMPTZ NULL,
    app_version VARCHAR(50) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_pos_devices_tenant_active_fingerprint
    ON pos_devices (tenant_id, device_fingerprint)
    WHERE status != 'DECOMMISSIONED';
CREATE INDEX idx_pos_devices_tenant_branch ON pos_devices (tenant_id, branch_id);
CREATE INDEX idx_pos_devices_tenant_status ON pos_devices (tenant_id, status);

CREATE TABLE pos_shifts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES pos_devices(id) ON DELETE CASCADE,
    cashier_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_generated_uuid UUID NOT NULL,
    is_cover_shift BOOLEAN NOT NULL DEFAULT FALSE,
    opening_cash_float NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    expected_closing_cash NUMERIC(19, 4) NULL,
    actual_closing_cash NUMERIC(19, 4) NULL,
    closing_cash_variance NUMERIC(19, 4) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'CLOSED', 'FORCE_CLOSED', 'EXCEPTION_RAISED')),
    opened_at TIMESTAMPTZ NOT NULL,
    closed_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_pos_shifts_client_uuid UNIQUE (tenant_id, client_generated_uuid)
);

-- Append-Only POS Shift Events
CREATE TABLE pos_shift_events (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_shift_id UUID NOT NULL REFERENCES pos_shifts(id) ON DELETE CASCADE,
    event_type VARCHAR(40) NOT NULL CHECK (event_type IN ('OPENED', 'CASH_IN', 'CASH_OUT', 'SHIFT_CLOSED_OFFLINE', 'CLOSED', 'FORCE_CLOSED')),
    amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Append-Only POS Orders & Lines
CREATE TABLE pos_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_shift_id UUID NOT NULL REFERENCES pos_shifts(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES pos_devices(id) ON DELETE CASCADE,
    client_generated_uuid UUID NOT NULL,
    aborted_qris_intent_id UUID NULL,
    receipt_number VARCHAR(100) NOT NULL,
    payment_method VARCHAR(30) NOT NULL CHECK (payment_method IN ('CASH', 'QRIS', 'CARD', 'EWALLET')),
    subtotal_amount NUMERIC(19, 4) NOT NULL,
    discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    service_charge_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_amount NUMERIC(19, 4) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PAID' CHECK (status IN ('PAID', 'COMMITTED')),
    transaction_timestamp TIMESTAMPTZ NOT NULL,
    posting_date DATE NOT NULL,
    snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_orders_client_uuid UNIQUE (tenant_id, client_generated_uuid),
    CONSTRAINT uq_pos_orders_receipt UNIQUE (tenant_id, receipt_number)
);

CREATE TABLE pos_order_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    pos_order_id UUID NOT NULL REFERENCES pos_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL,
    qty NUMERIC(19, 4) NOT NULL,
    base_qty NUMERIC(19, 4) NOT NULL,
    unit_price_snapshot NUMERIC(19, 4) NOT NULL,
    tax_rate_snapshot NUMERIC(6, 4) NOT NULL,
    cogs_unit_cost NUMERIC(19, 4) NOT NULL,
    line_total NUMERIC(19, 4) NOT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE pos_sync_inbox (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_id UUID NOT NULL,
    batch_idempotency_key UUID NOT NULL,
    payload JSONB NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    committed_at TIMESTAMPTZ NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED'
        CHECK (status IN ('RECEIVED', 'PROCESSING', 'COMMITTED', 'FAILED', 'RESOLVED')),
    failed_reason TEXT NULL,
    resolution_action VARCHAR(50) NULL
        CHECK (resolution_action IS NULL OR resolution_action IN ('RETRY_MASTER_SYNC', 'EDIT_RESUBMIT', 'DISCARD_SUSPENSE', 'MIXED_ITEM_RESOLUTION')),
    replaced_by_batch_key UUID NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    audit_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_sync_inbox_tenant_batch UNIQUE (tenant_id, batch_idempotency_key)
);

CREATE INDEX idx_pos_sync_inbox_tenant_status ON pos_sync_inbox (tenant_id, status);
CREATE INDEX idx_pos_sync_inbox_tenant_device ON pos_sync_inbox (tenant_id, device_id);

CREATE TABLE pos_sync_failed_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_sync_inbox_id UUID NOT NULL REFERENCES pos_sync_inbox(id) ON DELETE CASCADE,
    client_generated_uuid UUID NOT NULL,
    receipt_number VARCHAR(100) NOT NULL,
    error_code VARCHAR(80) NOT NULL,
    failure_reason TEXT NOT NULL,
    item_status VARCHAR(30) NOT NULL DEFAULT 'FAILED_PENDING'
        CHECK (item_status IN ('FAILED_PENDING', 'RESUBMITTED', 'RESOLVED_COMMITTED', 'DISCARDED_SUSPENSE')),
    resolution_action VARCHAR(50) NULL
        CHECK (resolution_action IS NULL OR resolution_action IN ('RETRY_MASTER_SYNC', 'EDIT_RESUBMIT', 'DISCARD_SUSPENSE')),
    replaced_by_batch_key UUID NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    resolution_notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_sync_failed_item_inbox_client UNIQUE (tenant_id, pos_sync_inbox_id, client_generated_uuid)
);

CREATE INDEX idx_pos_sync_failed_items_status ON pos_sync_failed_items (tenant_id, branch_id, item_status);
CREATE INDEX idx_pos_sync_failed_items_replaced ON pos_sync_failed_items (tenant_id, replaced_by_batch_key) WHERE replaced_by_batch_key IS NOT NULL;

CREATE TABLE quarantined_offline_batches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_id UUID NOT NULL,
    quarantine_batch_id UUID NOT NULL,
    reason_code VARCHAR(50) NOT NULL
        CHECK (reason_code IN (
            'POS_DEVICE_DECOMMISSIONED',
            'RECOVERED_OFFLINE_PENDING_REVIEW',
            'OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED',
            'HARD_SUSPENDED_REACTIVATION',
            'RECOVERED_AFTER_PURGE_AUDIT_ONLY'
        )),
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (status IN (
            'PENDING_REVIEW',
            'FORCE_COMMIT_TO_ACTIVE_LEDGER',
            'REJECT_AND_WRITE_OFF',
            'RECONCILE_WITH_ADJUSTMENT',
            'PURGED_LOST_DEVICE'
        )),
    payload JSONB NOT NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    purge_reason TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_quarantined_batches_tenant_batch UNIQUE (tenant_id, quarantine_batch_id)
);

CREATE TABLE pos_quarantined_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_id UUID NOT NULL,
    quarantined_batch_ref_id UUID NOT NULL REFERENCES quarantined_offline_batches(id) ON DELETE CASCADE,
    client_generated_uuid UUID NOT NULL,
    receipt_number VARCHAR(100) NULL,
    reason_code VARCHAR(50) NOT NULL
        CHECK (reason_code IN (
            'POS_DEVICE_DECOMMISSIONED',
            'RECOVERED_OFFLINE_PENDING_REVIEW',
            'OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED',
            'HARD_SUSPENDED_REACTIVATION',
            'RECOVERED_AFTER_PURGE_AUDIT_ONLY'
        )),
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (status IN (
            'PENDING_REVIEW',
            'FORCE_COMMIT_TO_ACTIVE_LEDGER',
            'REJECT_AND_WRITE_OFF',
            'RECONCILE_WITH_ADJUSTMENT',
            'PURGED_LOST_DEVICE'
        )),
    pos_order_id UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_quarantined_items_tenant_client UNIQUE (tenant_id, client_generated_uuid)
);
CREATE INDEX idx_pos_quarantined_items_device ON pos_quarantined_items (tenant_id, device_id, status);

CREATE TABLE pos_order_anomaly_audits (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_order_id UUID NOT NULL,
    rule_code VARCHAR(50) NOT NULL
        CHECK (rule_code IN (
            'ANOMALY_FLAG_NEEDS_AUDIT',
            'REVOKED_MANAGER_PIN_USED_OFFLINE',
            'QRIS_LATE_SETTLEMENT_CONFLICT',
            'FLAG_MANUAL_CLOCK_CALIBRATED'
        )),
    status VARCHAR(40) NOT NULL DEFAULT 'PENDING_AUDIT'
        CHECK (status IN (
            'PENDING_AUDIT',
            'AUDITED_ACCEPTED',
            'CHARGED_TO_STAFF_RECEIVABLE',
            'RESOLVED_REFUNDED',
            'RESOLVED_CASH_REVERSED'
        )),
    revoked_authorizer_id UUID NULL,
    pin_revoked_at TIMESTAMPTZ NULL,
    discrepancy_amount NUMERIC(19, 4) NOT NULL DEFAULT 0,
    resolution_notes TEXT NULL,
    reimbursement_journal_entry_id UUID NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_order_anomaly_order_rule UNIQUE (tenant_id, pos_order_id, rule_code)
);

CREATE TABLE opname_concurrent_offline_reviews (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    stock_opname_id UUID NOT NULL,
    pos_order_id UUID NOT NULL,
    product_id UUID NOT NULL,
    offline_qty_delta NUMERIC(19, 4) NOT NULL,
    reason_code VARCHAR(50) NOT NULL DEFAULT 'OPNAME_CONCURRENT_OFFLINE_TX',
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (status IN ('PENDING_REVIEW', 'ADJUSTMENT_POSTED', 'ACCEPTED_AS_IS')),
    adjustment_journal_entry_id UUID NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    resolution_notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_opname_concurrent_offline UNIQUE (tenant_id, stock_opname_id, pos_order_id, product_id)
);

CREATE TABLE payroll_batches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE CASCADE,
    period_year_month CHAR(7) NOT NULL,
    batch_scope VARCHAR(30) NOT NULL
        CHECK (batch_scope IN ('REGULAR_STAFF', 'EXECUTIVE_OFFICER', 'OWNER_PAYROLL')),
    status VARCHAR(40) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN (
            'DRAFT', 'VERIFIED', 'AWAITING_AUDITOR_SIGN_OFF',
            'APPROVED_FOR_DISBURSEMENT', 'REJECTED_BY_AUDITOR',
            'DISBURSED', 'PARTIALLY_FAILED_DISBURSEMENT'
        )),
    requires_auditor_oversight BOOLEAN NOT NULL DEFAULT FALSE,
    auditor_challenge_hash VARCHAR(64) NULL,
    auditor_challenge_expires_at TIMESTAMPTZ NULL,
    auditor_challenge_consumed_at TIMESTAMPTZ NULL,
    auditor_signed_at TIMESTAMPTZ NULL,
    secondary_oversight_token TEXT NULL,
    created_by UUID NOT NULL,
    approved_by UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_payroll_batches_auditor_challenge
    ON payroll_batches (auditor_challenge_hash)
    WHERE auditor_challenge_hash IS NOT NULL;

CREATE TABLE employee_shortage_claims (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    employee_user_id UUID NOT NULL,
    source_type VARCHAR(40) NOT NULL
        CHECK (source_type IN ('SHIFT_VARIANCE', 'ANOMALY_AUDIT', 'DECOMMISSION_LOSS')),
    source_reference_id UUID NOT NULL,
    total_claim_amount NUMERIC(19, 4) NOT NULL,
    deducted_amount NUMERIC(19, 4) NOT NULL DEFAULT 0,
    remaining_balance NUMERIC(19, 4) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'PARTIALLY_SETTLED', 'FULLY_SETTLED', 'WRITTEN_OFF')),
    last_payroll_batch_id UUID NULL REFERENCES payroll_batches(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_claim_balance_non_negative CHECK (remaining_balance >= 0)
);

CREATE INDEX idx_employee_shortage_claims_balance
    ON employee_shortage_claims (tenant_id, employee_user_id, status)
    WHERE status IN ('OPEN', 'PARTIALLY_SETTLED');
SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS employee_shortage_claims CASCADE;
DROP TABLE IF EXISTS payroll_batches CASCADE;
DROP TABLE IF EXISTS opname_concurrent_offline_reviews CASCADE;
DROP TABLE IF EXISTS pos_order_anomaly_audits CASCADE;
DROP TABLE IF EXISTS pos_quarantined_items CASCADE;
DROP TABLE IF EXISTS quarantined_offline_batches CASCADE;
DROP TABLE IF EXISTS pos_sync_failed_items CASCADE;
DROP TABLE IF EXISTS pos_sync_inbox CASCADE;
DROP TABLE IF EXISTS pos_order_lines CASCADE;
DROP TABLE IF EXISTS pos_orders CASCADE;
DROP TABLE IF EXISTS pos_shift_events CASCADE;
DROP TABLE IF EXISTS pos_shifts CASCADE;
DROP TABLE IF EXISTS pos_devices CASCADE;
SQL);
    }
};

