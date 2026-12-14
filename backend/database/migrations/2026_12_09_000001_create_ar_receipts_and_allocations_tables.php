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
-- 1. Enterprise AR Receipts (separates customer cash/bank inflow from invoice allocation)
CREATE TABLE ar_receipts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    receipt_number VARCHAR(60) NOT NULL,
    cash_bank_account_id UUID NOT NULL REFERENCES cash_bank_accounts(id) ON DELETE RESTRICT,
    payment_date DATE NOT NULL,
    transfer_reference VARCHAR(120) NOT NULL,
    received_amount NUMERIC(19, 4) NOT NULL CHECK (received_amount > 0),
    allocated_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (allocated_amount >= 0),
    unallocated_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (unallocated_amount >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'POSTED'
        CHECK (status IN ('POSTED', 'VOIDED')),
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_ar_receipts_tenant_number UNIQUE (tenant_id, receipt_number),
    CONSTRAINT chk_ar_receipts_split CHECK (ABS((allocated_amount + unallocated_amount) - received_amount) <= 0.0001)
);
CREATE INDEX idx_ar_receipts_branch_date ON ar_receipts (tenant_id, branch_id, payment_date DESC, created_at DESC);
CREATE INDEX idx_ar_receipts_customer ON ar_receipts (tenant_id, customer_id, created_at DESC);
CREATE INDEX idx_ar_receipts_branch_ref_norm ON ar_receipts (tenant_id, branch_id, LOWER(BTRIM(transfer_reference)));
CREATE INDEX idx_ar_receipts_unallocated ON ar_receipts (tenant_id, customer_id) WHERE unallocated_amount > 0 AND status = 'POSTED';

-- 2. Enterprise AR Allocations (many-to-many junction between receipts and sales invoices)
CREATE TABLE ar_allocations (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    ar_receipt_id UUID NOT NULL REFERENCES ar_receipts(id) ON DELETE CASCADE,
    sales_invoice_id UUID NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
    allocated_amount NUMERIC(19, 4) NOT NULL CHECK (allocated_amount > 0),
    allocated_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    allocated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_ar_allocations_invoice ON ar_allocations (tenant_id, sales_invoice_id, allocated_at DESC);
CREATE INDEX idx_ar_allocations_receipt ON ar_allocations (tenant_id, ar_receipt_id);

-- 3. Post-paid Credit Note AR vs Overpayment Liability (2115) split columns
ALTER TABLE credit_notes
    ADD COLUMN IF NOT EXISTS ar_credited_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (ar_credited_amount >= 0),
    ADD COLUMN IF NOT EXISTS credit_liability_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (credit_liability_amount >= 0);

UPDATE credit_notes
SET ar_credited_amount = total_amount,
    credit_liability_amount = 0.0000
WHERE status = 'POSTED'
  AND ar_credited_amount = 0
  AND credit_liability_amount = 0;

-- 4. FORCE ROW LEVEL SECURITY + tenant_isolation_policy
ALTER TABLE ar_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON ar_receipts
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE ar_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_allocations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON ar_allocations
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 5. Least-Privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON ar_receipts, ar_allocations
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS ar_allocations CASCADE;
DROP TABLE IF EXISTS ar_receipts CASCADE;
ALTER TABLE credit_notes
    DROP COLUMN IF EXISTS credit_liability_amount,
    DROP COLUMN IF EXISTS ar_credited_amount;
SQL);
    }
};
