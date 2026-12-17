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
CREATE TABLE nsfp_allocations (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    fiscal_year SMALLINT NOT NULL CHECK (fiscal_year BETWEEN 2000 AND 2100),
    transaction_code VARCHAR(3) NOT NULL DEFAULT '010',
    prefix VARCHAR(32) NOT NULL,
    start_number BIGINT NOT NULL,
    end_number BIGINT NOT NULL,
    next_number BIGINT NOT NULL,
    zero_pad_length SMALLINT NOT NULL DEFAULT 8 CHECK (zero_pad_length BETWEEN 4 AND 16),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXHAUSTED', 'CLOSED')),
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_nsfp_range CHECK (
        start_number >= 0
        AND end_number >= start_number
        AND next_number >= start_number
        AND next_number <= end_number + 1
    )
);

CREATE INDEX idx_nsfp_allocations_tenant_status
    ON nsfp_allocations (tenant_id, status, fiscal_year, branch_id);

ALTER TABLE nsfp_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE nsfp_allocations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON nsfp_allocations
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON nsfp_allocations
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS nsfp_allocation_id UUID NULL REFERENCES nsfp_allocations(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS tax_invoice_date DATE NULL,
    ADD COLUMN IF NOT EXISTS tax_transaction_code VARCHAR(4) NOT NULL DEFAULT '01';

CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_invoices_tenant_tax_invoice_no
    ON sales_invoices (tenant_id, tax_invoice_no)
    WHERE tax_invoice_no IS NOT NULL AND status <> 'VOIDED';

ALTER TABLE ar_receipts
    ADD COLUMN IF NOT EXISTS pph_withheld_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (pph_withheld_amount >= 0),
    ADD COLUMN IF NOT EXISTS pph_tax_category VARCHAR(20) NULL
        CHECK (pph_tax_category IS NULL OR pph_tax_category IN ('PPH_23', 'PPH_4_2')),
    ADD COLUMN IF NOT EXISTS pph_tax_rate NUMERIC(7, 4) NULL
        CHECK (pph_tax_rate IS NULL OR (pph_tax_rate >= 0 AND pph_tax_rate <= 100)),
    ADD COLUMN IF NOT EXISTS pph_certificate_number VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS pph_certificate_date DATE NULL,
    ADD COLUMN IF NOT EXISTS withholding_tax_certificate_id UUID NULL REFERENCES withholding_tax_certificates(id) ON DELETE SET NULL;

ALTER TABLE ar_receipts
    DROP CONSTRAINT IF EXISTS chk_ar_receipts_split;

ALTER TABLE ar_receipts
    ADD CONSTRAINT chk_ar_receipts_split
    CHECK (ABS((allocated_amount + refunded_amount + unallocated_amount) - (received_amount + pph_withheld_amount)) <= 0.0001);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE ar_receipts
    DROP CONSTRAINT IF EXISTS chk_ar_receipts_split;

ALTER TABLE ar_receipts
    DROP COLUMN IF EXISTS withholding_tax_certificate_id,
    DROP COLUMN IF EXISTS pph_certificate_date,
    DROP COLUMN IF EXISTS pph_certificate_number,
    DROP COLUMN IF EXISTS pph_tax_rate,
    DROP COLUMN IF EXISTS pph_tax_category,
    DROP COLUMN IF EXISTS pph_withheld_amount;

ALTER TABLE ar_receipts
    ADD CONSTRAINT chk_ar_receipts_split
    CHECK (ABS((allocated_amount + refunded_amount + unallocated_amount) - received_amount) <= 0.0001);

DROP INDEX IF EXISTS uq_sales_invoices_tenant_tax_invoice_no;

ALTER TABLE sales_invoices
    DROP COLUMN IF EXISTS tax_transaction_code,
    DROP COLUMN IF EXISTS tax_invoice_date,
    DROP COLUMN IF EXISTS nsfp_allocation_id;

DROP TABLE IF EXISTS nsfp_allocations CASCADE;
SQL);
    }
};
