<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP Sprint 3B migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
-- 1. Supporting columns on existing Sales, Purchasing, Accounting, & Claims tables
ALTER TABLE customers
    ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS payment_terms_days SMALLINT NOT NULL DEFAULT 30,
    ADD COLUMN IF NOT EXISTS tax_id_npwp VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS address TEXT NULL,
    ADD COLUMN IF NOT EXISTS pending_credit_limit NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS credit_limit_change_status VARCHAR(30) NOT NULL DEFAULT 'NONE';

ALTER TABLE sales_quotations
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS converted_sales_order_id UUID NULL,
    ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ NULL;

ALTER TABLE sales_orders
    ADD COLUMN IF NOT EXISTS sales_quotation_id UUID NULL REFERENCES sales_quotations(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS payment_terms_type VARCHAR(20) NOT NULL DEFAULT 'CASH',
    ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS has_special_discount BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS idempotency_key UUID NULL,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ NULL;

ALTER TABLE sales_orders DROP CONSTRAINT IF EXISTS sales_orders_status_check;
ALTER TABLE sales_orders ADD CONSTRAINT sales_orders_status_check
    CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED'));

ALTER TABLE sales_orders DROP CONSTRAINT IF EXISTS sales_orders_payment_terms_type_check;
ALTER TABLE sales_orders ADD CONSTRAINT sales_orders_payment_terms_type_check
    CHECK (payment_terms_type IN ('CASH', 'CREDIT'));

ALTER TABLE sales_orders DROP CONSTRAINT IF EXISTS uq_so_idempotency;
ALTER TABLE sales_orders ADD CONSTRAINT uq_so_idempotency UNIQUE (tenant_id, idempotency_key);

ALTER TABLE sales_quotations DROP CONSTRAINT IF EXISTS fk_quotations_converted_so;
ALTER TABLE sales_quotations ADD CONSTRAINT fk_quotations_converted_so
    FOREIGN KEY (converted_sales_order_id) REFERENCES sales_orders(id) ON DELETE SET NULL;

ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN (
        'GRN', 'SALES_DO', 'SALES_RETURN', 'POS_SALE', 'POS_VOID', 'POS_REFUND',
        'OPNAME_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE'
    ));

-- 2. Canonical Tech 10 Sales & Outbound Delivery Line Tables
CREATE TABLE sales_quotation_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sales_quotation_id UUID NOT NULL REFERENCES sales_quotations(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000
);
CREATE INDEX idx_sales_quotation_lines_sq ON sales_quotation_lines (tenant_id, sales_quotation_id);

CREATE TABLE sales_order_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sales_order_id UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    ordered_qty NUMERIC(19, 4) NOT NULL CHECK (ordered_qty > 0),
    delivered_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (delivered_qty >= 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_sales_order_lines_so ON sales_order_lines (tenant_id, sales_order_id);

CREATE TABLE delivery_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    sales_order_id UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    do_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DISPATCHED'
        CHECK (status IN ('PENDING', 'PARTIAL', 'DISPATCHED', 'HOLD_OOS_CONFLICT', 'CANCELLED')),
    courier_name VARCHAR(100) NULL,
    tracking_number VARCHAR(120) NULL,
    notes TEXT NULL,
    dispatched_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    dispatched_at TIMESTAMPTZ NULL,
    idempotency_key UUID NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_do_tenant_number UNIQUE (tenant_id, do_number),
    CONSTRAINT uq_do_idempotency UNIQUE (tenant_id, idempotency_key)
);
CREATE INDEX idx_delivery_orders_branch_so ON delivery_orders (tenant_id, branch_id, sales_order_id);

CREATE TABLE delivery_order_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    delivery_order_id UUID NOT NULL REFERENCES delivery_orders(id) ON DELETE CASCADE,
    sales_order_line_id UUID NOT NULL REFERENCES sales_order_lines(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    requested_qty NUMERIC(19, 4) NOT NULL CHECK (requested_qty > 0),
    dispatched_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (dispatched_qty >= 0),
    backorder_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (backorder_qty >= 0),
    unit_cost_snapshot NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_delivery_order_lines_do ON delivery_order_lines (tenant_id, delivery_order_id);

ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS delivery_order_id UUID NULL REFERENCES delivery_orders(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS tax_invoice_no VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS credited_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS ar_verified_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS ar_payment_reference VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS ar_cash_bank_account_id UUID NULL REFERENCES cash_bank_accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS idempotency_key UUID NULL;

ALTER TABLE sales_invoices DROP CONSTRAINT IF EXISTS uq_invoices_idempotency;
ALTER TABLE sales_invoices ADD CONSTRAINT uq_invoices_idempotency UNIQUE (tenant_id, idempotency_key);

CREATE TABLE sales_invoice_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sales_invoice_id UUID NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
    sales_order_line_id UUID NULL REFERENCES sales_order_lines(id) ON DELETE SET NULL,
    product_id UUID NULL REFERENCES products(id) ON DELETE SET NULL,
    description VARCHAR(255) NOT NULL,
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_sales_invoice_lines_inv ON sales_invoice_lines (tenant_id, sales_invoice_id);

ALTER TABLE credit_notes
    ADD COLUMN IF NOT EXISTS reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS return_received_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS return_received_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS posted_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS posted_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS reversal_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE credit_note_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    credit_note_id UUID NOT NULL REFERENCES credit_notes(id) ON DELETE CASCADE,
    product_id UUID NULL REFERENCES products(id) ON DELETE SET NULL,
    return_condition VARCHAR(30) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (return_condition IN ('AVAILABLE', 'DAMAGED_QUARANTINE', 'PRICE_ADJUSTMENT')),
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000
);
CREATE INDEX idx_credit_note_lines_cn ON credit_note_lines (tenant_id, credit_note_id);

-- 3. Finance, Cash & Bank Reconciliation, Tax Amendments, Period Reopen, & Shortage Claims Support
ALTER TABLE supplier_bills
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS paid_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_payment_reference VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS last_paid_cash_bank_account_id UUID NULL REFERENCES cash_bank_accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS settlement_approval_item_id UUID NULL;

ALTER TABLE cash_bank_accounts
    ADD COLUMN IF NOT EXISTS bank_name VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS account_number VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS last_reconciled_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_reconciled_balance NUMERIC(19, 4) NULL;

ALTER TABLE journal_entries
    ADD COLUMN IF NOT EXISTS reversal_of_journal_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_journal_entries_branch_date
    ON journal_entries (tenant_id, branch_id, posting_date DESC);

CREATE INDEX IF NOT EXISTS idx_journal_entries_reversal_of
    ON journal_entries (tenant_id, reversal_of_journal_id)
    WHERE reversal_of_journal_id IS NOT NULL;

ALTER TABLE accounting_periods
    ADD COLUMN IF NOT EXISTS reopen_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS reopen_requested_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reopen_requested_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS compliance_clearance_status VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS compliance_clearance_notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS compliance_decided_by UUID NULL,
    ADD COLUMN IF NOT EXISTS compliance_decided_at TIMESTAMPTZ NULL;

ALTER TABLE employee_shortage_claims
    ADD COLUMN IF NOT EXISTS settlement_method VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS receipt_attachment_key VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS cash_bank_account_id UUID NULL REFERENCES cash_bank_accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS settlement_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS resolved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS resolution_notes TEXT NULL;

ALTER TABLE approval_items
    ADD COLUMN IF NOT EXISTS action_payload JSONB NULL;

CREATE TABLE bank_reconciliations (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    cash_bank_account_id UUID NOT NULL REFERENCES cash_bank_accounts(id) ON DELETE CASCADE,
    reconciliation_number VARCHAR(60) NOT NULL,
    statement_date DATE NOT NULL,
    statement_ending_balance NUMERIC(19, 4) NOT NULL,
    book_balance_snapshot NUMERIC(19, 4) NOT NULL,
    difference_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS'
        CHECK (status IN ('IN_PROGRESS', 'PENDING_APPROVAL', 'RECONCILED', 'CANCELLED')),
    notes TEXT NULL,
    reconciled_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    reconciled_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_bank_rec_number UNIQUE (tenant_id, reconciliation_number)
);
CREATE INDEX idx_bank_reconciliations_branch ON bank_reconciliations (tenant_id, branch_id, status);

CREATE TABLE bank_statement_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    bank_reconciliation_id UUID NOT NULL REFERENCES bank_reconciliations(id) ON DELETE CASCADE,
    line_date DATE NOT NULL,
    reference_no VARCHAR(120) NULL,
    description VARCHAR(255) NOT NULL,
    amount NUMERIC(19, 4) NOT NULL CHECK (amount > 0),
    direction VARCHAR(10) NOT NULL CHECK (direction IN ('CREDIT', 'DEBIT')),
    is_matched BOOLEAN NOT NULL DEFAULT FALSE,
    matched_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_bank_statement_lines_rec ON bank_statement_lines (tenant_id, bank_reconciliation_id);

CREATE TABLE tax_amendment_records (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_order_id UUID NULL REFERENCES pos_orders(id) ON DELETE SET NULL,
    original_period_ym CHAR(7) NOT NULL,
    amended_period_ym CHAR(7) NOT NULL,
    tax_type VARCHAR(20) NOT NULL DEFAULT 'PPN' CHECK (tax_type IN ('PPN', 'PB1', 'PPH21', 'PPH23')),
    dpp_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(40) NOT NULL DEFAULT 'TAX_RETROACTIVE_AMENDMENT_REQUIRED'
        CHECK (status IN ('TAX_RETROACTIVE_AMENDMENT_REQUIRED', 'EXPORTED_DRAFT', 'AMENDMENT_FILED')),
    bpe_number VARCHAR(120) NULL,
    filed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    filed_at TIMESTAMPTZ NULL,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_tax_amendment_records_branch ON tax_amendment_records (tenant_id, branch_id, status);

CREATE INDEX IF NOT EXISTS idx_sales_orders_branch_status ON sales_orders (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_branch_status ON sales_invoices (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_notes_branch_status ON credit_notes (tenant_id, branch_id, status, created_at DESC);
SQL);

        $newTenantTables = [
            'sales_quotation_lines',
            'sales_order_lines',
            'delivery_orders',
            'delivery_order_lines',
            'sales_invoice_lines',
            'credit_note_lines',
            'bank_reconciliations',
            'bank_statement_lines',
            'tax_amendment_records',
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

GRANT SELECT, INSERT, UPDATE, DELETE ON {$table} TO app_runtime, app_super_admin;
GRANT SELECT, DELETE ON {$table} TO app_compliance_worker;
SQL);
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS tax_amendment_records CASCADE;
DROP TABLE IF EXISTS bank_statement_lines CASCADE;
DROP TABLE IF EXISTS bank_reconciliations CASCADE;
DROP TABLE IF EXISTS credit_note_lines CASCADE;
DROP TABLE IF EXISTS sales_invoice_lines CASCADE;
DROP TABLE IF EXISTS delivery_order_lines CASCADE;
DROP TABLE IF EXISTS delivery_orders CASCADE;
DROP TABLE IF EXISTS sales_order_lines CASCADE;
DROP TABLE IF EXISTS sales_quotation_lines CASCADE;

ALTER TABLE approval_items DROP COLUMN IF EXISTS action_payload;
ALTER TABLE employee_shortage_claims
    DROP COLUMN IF EXISTS resolution_notes,
    DROP COLUMN IF EXISTS resolved_at,
    DROP COLUMN IF EXISTS resolved_by,
    DROP COLUMN IF EXISTS settlement_journal_entry_id,
    DROP COLUMN IF EXISTS cash_bank_account_id,
    DROP COLUMN IF EXISTS receipt_attachment_key,
    DROP COLUMN IF EXISTS settlement_method;

ALTER TABLE accounting_periods
    DROP COLUMN IF EXISTS compliance_decided_at,
    DROP COLUMN IF EXISTS compliance_decided_by,
    DROP COLUMN IF EXISTS compliance_clearance_notes,
    DROP COLUMN IF EXISTS compliance_clearance_status,
    DROP COLUMN IF EXISTS reopen_requested_at,
    DROP COLUMN IF EXISTS reopen_requested_by,
    DROP COLUMN IF EXISTS reopen_reason;

ALTER TABLE journal_entries DROP COLUMN IF EXISTS reversal_of_journal_id;

ALTER TABLE cash_bank_accounts
    DROP COLUMN IF EXISTS last_reconciled_balance,
    DROP COLUMN IF EXISTS last_reconciled_at,
    DROP COLUMN IF EXISTS is_active,
    DROP COLUMN IF EXISTS account_number,
    DROP COLUMN IF EXISTS bank_name;

ALTER TABLE supplier_bills
    DROP COLUMN IF EXISTS settlement_approval_item_id,
    DROP COLUMN IF EXISTS last_paid_cash_bank_account_id,
    DROP COLUMN IF EXISTS last_payment_reference,
    DROP COLUMN IF EXISTS paid_at,
    DROP COLUMN IF EXISTS paid_by,
    DROP COLUMN IF EXISTS approved_at,
    DROP COLUMN IF EXISTS verified_at;

ALTER TABLE credit_notes
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS reversal_journal_entry_id,
    DROP COLUMN IF EXISTS posted_at,
    DROP COLUMN IF EXISTS posted_by,
    DROP COLUMN IF EXISTS return_received_at,
    DROP COLUMN IF EXISTS return_received_by,
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS reason;

ALTER TABLE sales_invoices
    DROP COLUMN IF EXISTS idempotency_key,
    DROP COLUMN IF EXISTS ar_cash_bank_account_id,
    DROP COLUMN IF EXISTS ar_payment_reference,
    DROP COLUMN IF EXISTS ar_verified_at,
    DROP COLUMN IF EXISTS credited_amount,
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS tax_invoice_no,
    DROP COLUMN IF EXISTS delivery_order_id;

ALTER TABLE sales_quotations DROP CONSTRAINT IF EXISTS fk_quotations_converted_so;
ALTER TABLE sales_orders
    DROP COLUMN IF EXISTS confirmed_at,
    DROP COLUMN IF EXISTS submitted_at,
    DROP COLUMN IF EXISTS idempotency_key,
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS has_special_discount,
    DROP COLUMN IF EXISTS discount_amount,
    DROP COLUMN IF EXISTS payment_terms_type,
    DROP COLUMN IF EXISTS sales_quotation_id;

ALTER TABLE sales_quotations
    DROP COLUMN IF EXISTS sent_at,
    DROP COLUMN IF EXISTS converted_sales_order_id,
    DROP COLUMN IF EXISTS rejection_reason,
    DROP COLUMN IF EXISTS notes;

ALTER TABLE customers
    DROP COLUMN IF EXISTS credit_limit_change_status,
    DROP COLUMN IF EXISTS pending_credit_limit,
    DROP COLUMN IF EXISTS address,
    DROP COLUMN IF EXISTS tax_id_npwp,
    DROP COLUMN IF EXISTS payment_terms_days,
    DROP COLUMN IF EXISTS credit_limit;
SQL);
    }
};
