<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
-- Accounting, Immutable General Ledger, Audit Logs, Tax Vault, & Xendit Payment Tables

CREATE TABLE chart_of_accounts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE CASCADE,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'COGS', 'EXPENSE')),
    is_interbranch_clearing BOOLEAN NOT NULL DEFAULT FALSE,
    is_system_account BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_coa_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE accounting_periods (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    period_year_month CHAR(7) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'LOCKED', 'REOPENED_48H', 'PENDING_COMPLIANCE_CLEARANCE', 'REOPEN_REJECTED_BY_COMPLIANCE')),
    reopen_count SMALLINT NOT NULL DEFAULT 0,
    reopen_window_ends_at TIMESTAMPTZ NULL,
    locked_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    locked_at TIMESTAMPTZ NULL,
    CONSTRAINT uq_periods_branch_ym UNIQUE (tenant_id, branch_id, period_year_month)
);

CREATE TABLE cash_bank_accounts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    coa_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('CASH', 'BANK', 'XENDIT_CLEARING')),
    balance NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Append-Only General Ledger
CREATE TABLE journal_entries (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    journal_number VARCHAR(60) NOT NULL,
    source_type VARCHAR(50) NOT NULL,
    source_id UUID NULL,
    posting_date DATE NOT NULL,
    transaction_date TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED')),
    description TEXT NOT NULL,
    idempotency_key UUID NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_journal_tenant_number UNIQUE (tenant_id, journal_number),
    CONSTRAINT uq_journal_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE journal_entry_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    coa_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE CASCADE,
    debit NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (debit >= 0),
    credit NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (credit >= 0),
    memo TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_jel_one_side_positive CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);

-- Append-Only Tenant Audit Log
CREATE TABLE activity_logs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    actor_id UUID NULL,
    event_type VARCHAR(80) NOT NULL,
    rule_code VARCHAR(60) NULL,
    target_type VARCHAR(64) NULL,
    target_id UUID NULL,
    audit_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address INET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Encrypted Tax Vault (UU KUP 10-Year Retention)
CREATE TABLE tax_compliance_vault (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    entity_type VARCHAR(30) NOT NULL CHECK (entity_type IN ('TENANT', 'CUSTOMER', 'SUPPLIER', 'EMPLOYEE')),
    entity_id UUID NOT NULL,
    pseudonym_id CHAR(64) NOT NULL,
    encrypted_tax_payload BYTEA NOT NULL,
    kms_key_id VARCHAR(120) NOT NULL,
    retention_until DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Xendit Payment Gateway Tables (Tech 09 §7)
CREATE TABLE tenant_payment_configs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    xendit_sub_account_id VARCHAR(100) NULL,
    xendit_account_status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    is_qris_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_va_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_card_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    split_fee_rule_id VARCHAR(100) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tenant_payment_configs_tenant UNIQUE (tenant_id)
);

CREATE UNIQUE INDEX uq_tenant_payment_configs_sub_account
    ON tenant_payment_configs (xendit_sub_account_id)
    WHERE xendit_sub_account_id IS NOT NULL;

CREATE TABLE payment_transactions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    reference_type VARCHAR(50) NOT NULL,
    reference_id UUID NOT NULL,
    client_generated_uuid UUID NULL,
    xendit_id VARCHAR(100) NOT NULL,
    xendit_external_id VARCHAR(100) NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    gross_amount NUMERIC(19, 4) NOT NULL,
    fee_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    net_amount NUMERIC(19, 4) NOT NULL,
    status VARCHAR(30) NOT NULL,
    paid_at TIMESTAMPTZ NULL,
    checkout_snapshot JSONB NULL,
    raw_response JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payment_transactions_external UNIQUE (xendit_external_id),
    CONSTRAINT uq_payment_transactions_xendit_id UNIQUE (xendit_id)
);
CREATE INDEX idx_payment_transactions_tenant_ref ON payment_transactions (tenant_id, reference_type, reference_id);

-- Global Non-RLS Durable Webhook Inbox
CREATE TABLE payment_webhook_events (
    id UUID PRIMARY KEY,
    provider VARCHAR(30) NOT NULL DEFAULT 'XENDIT',
    event_id VARCHAR(150) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    resolved_tenant_id UUID NULL,
    payload JSONB NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'RECEIVED',
    failure_reason TEXT NULL,
    processed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payment_webhook_events_event UNIQUE (provider, event_id)
);
CREATE INDEX idx_payment_webhook_events_status ON payment_webhook_events (status, created_at);

CREATE TABLE payout_batches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE CASCADE,
    payroll_batch_id UUID NULL REFERENCES payroll_batches(id) ON DELETE CASCADE,
    batch_reference VARCHAR(100) NOT NULL,
    source_type VARCHAR(50) NOT NULL,
    total_recipients INT NOT NULL,
    total_amount NUMERIC(19, 4) NOT NULL,
    total_fee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL',
    authorized_by_user_id UUID NOT NULL,
    secondary_oversight_token VARCHAR(255) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payout_batches_reference UNIQUE (batch_reference)
);
CREATE INDEX idx_payout_batches_tenant_ref ON payout_batches (tenant_id, batch_reference);

CREATE TABLE payout_batch_items (
    id UUID PRIMARY KEY,
    payout_batch_id UUID NOT NULL REFERENCES payout_batches(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    recipient_reference_id UUID NOT NULL,
    bank_code VARCHAR(30) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    account_holder_name VARCHAR(150) NOT NULL,
    amount NUMERIC(19, 4) NOT NULL,
    xendit_disbursement_id VARCHAR(100) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'QUEUED',
    failure_code VARCHAR(100) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_payout_batch_items_disbursement_id
    ON payout_batch_items (xendit_disbursement_id)
    WHERE xendit_disbursement_id IS NOT NULL;
SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS payout_batch_items CASCADE;
DROP TABLE IF EXISTS payout_batches CASCADE;
DROP TABLE IF EXISTS payment_webhook_events CASCADE;
DROP TABLE IF EXISTS payment_transactions CASCADE;
DROP TABLE IF EXISTS tenant_payment_configs CASCADE;
DROP TABLE IF EXISTS tax_compliance_vault CASCADE;
DROP TABLE IF EXISTS activity_logs CASCADE;
DROP TABLE IF EXISTS journal_entry_lines CASCADE;
DROP TABLE IF EXISTS journal_entries CASCADE;
DROP TABLE IF EXISTS cash_bank_accounts CASCADE;
DROP TABLE IF EXISTS accounting_periods CASCADE;
DROP TABLE IF EXISTS chart_of_accounts CASCADE;
SQL);
    }
};

