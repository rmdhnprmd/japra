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
-- 1. Track refunded portion on AR receipts and keep allocation + refund + unallocated invariant
ALTER TABLE ar_receipts
    ADD COLUMN IF NOT EXISTS refunded_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (refunded_amount >= 0);

ALTER TABLE ar_receipts
    DROP CONSTRAINT IF EXISTS chk_ar_receipts_split;

ALTER TABLE ar_receipts
    ADD CONSTRAINT chk_ar_receipts_split
    CHECK (ABS((allocated_amount + refunded_amount + unallocated_amount) - received_amount) <= 0.0001);

-- 2. Track remaining customer liability (2115) on post-paid Credit Notes
ALTER TABLE credit_notes
    ADD COLUMN IF NOT EXISTS credit_liability_remaining NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (credit_liability_remaining >= 0);

UPDATE credit_notes
SET credit_liability_remaining = credit_liability_amount
WHERE status = 'POSTED'
  AND credit_liability_amount > 0
  AND credit_liability_remaining = 0;

ALTER TABLE credit_notes
    ADD CONSTRAINT chk_credit_notes_liability_remaining
    CHECK (credit_liability_remaining <= credit_liability_amount + 0.0001);

CREATE INDEX idx_credit_notes_liability_rem
    ON credit_notes (tenant_id, branch_id)
    WHERE credit_liability_remaining > 0 AND status = 'POSTED';

-- 3. AR Credit Applications (applying Customer Overpayment Liability 2115 -> Sales Invoice AR 1120)
CREATE TABLE ar_credit_applications (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    sales_invoice_id UUID NOT NULL REFERENCES sales_invoices(id) ON DELETE RESTRICT,
    application_number VARCHAR(60) NOT NULL,
    source_type VARCHAR(30) NOT NULL CHECK (source_type IN ('AR_RECEIPT', 'CREDIT_NOTE')),
    source_id UUID NOT NULL,
    applied_amount NUMERIC(19, 4) NOT NULL CHECK (applied_amount > 0),
    application_date DATE NOT NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    applied_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_ar_credit_apps_customer ON ar_credit_applications (tenant_id, customer_id, applied_at DESC);
CREATE INDEX idx_ar_credit_apps_invoice ON ar_credit_applications (tenant_id, sales_invoice_id, applied_at DESC);
CREATE INDEX idx_ar_credit_apps_branch_date ON ar_credit_applications (tenant_id, branch_id, application_date DESC);

-- 4. Customer Refunds (disbursing Customer Overpayment Liability 2115 via Approval Inbox -> Cash/Bank)
CREATE TABLE customer_refunds (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    refund_number VARCHAR(60) NOT NULL,
    cash_bank_account_id UUID NOT NULL REFERENCES cash_bank_accounts(id) ON DELETE RESTRICT,
    amount NUMERIC(19, 4) NOT NULL CHECK (amount > 0),
    refund_date DATE NOT NULL,
    transfer_reference VARCHAR(120) NULL,
    reason TEXT NOT NULL,
    notes TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (status IN ('PENDING_APPROVAL', 'POSTED', 'REJECTED', 'CANCELLED')),
    source_breakdown JSONB NULL,
    approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    requested_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ NULL,
    posted_at TIMESTAMPTZ NULL,
    rejection_reason TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_customer_refunds_tenant_number UNIQUE (tenant_id, refund_number)
);
CREATE INDEX idx_customer_refunds_customer ON customer_refunds (tenant_id, customer_id, created_at DESC);
CREATE INDEX idx_customer_refunds_branch_status ON customer_refunds (tenant_id, branch_id, status);
CREATE INDEX idx_customer_refunds_pending ON customer_refunds (tenant_id, branch_id, customer_id) WHERE status = 'PENDING_APPROVAL';

-- 5. FORCE ROW LEVEL SECURITY + tenant_isolation_policy
ALTER TABLE ar_credit_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_credit_applications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON ar_credit_applications
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE customer_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON customer_refunds
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 6. Least-Privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON ar_credit_applications, customer_refunds
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS customer_refunds CASCADE;
DROP TABLE IF EXISTS ar_credit_applications CASCADE;

ALTER TABLE credit_notes
    DROP CONSTRAINT IF EXISTS chk_credit_notes_liability_remaining,
    DROP COLUMN IF EXISTS credit_liability_remaining;

ALTER TABLE ar_receipts
    DROP CONSTRAINT IF EXISTS chk_ar_receipts_split;

ALTER TABLE ar_receipts
    DROP COLUMN IF EXISTS refunded_amount;

ALTER TABLE ar_receipts
    ADD CONSTRAINT chk_ar_receipts_split
    CHECK (ABS((allocated_amount + unallocated_amount) - received_amount) <= 0.0001);
SQL);
    }
};
