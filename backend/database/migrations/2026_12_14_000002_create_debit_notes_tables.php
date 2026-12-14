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
CREATE TABLE debit_notes (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    supplier_bill_id UUID NULL REFERENCES supplier_bills(id) ON DELETE SET NULL,
    goods_received_note_id UUID NULL REFERENCES goods_received_notes(id) ON DELETE SET NULL,
    dn_number VARCHAR(60) NOT NULL,
    return_type VARCHAR(30) NOT NULL DEFAULT 'PHYSICAL_RETURN'
        CHECK (return_type IN ('PHYSICAL_RETURN', 'PRICE_ADJUSTMENT')),
    reason VARCHAR(255) NOT NULL,
    notes TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'CANCELLED')),
    subtotal NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (subtotal >= 0),
    tax_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (tax_amount >= 0),
    total_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (total_amount >= 0),
    ap_debited_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (ap_debited_amount >= 0),
    supplier_credit_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (supplier_credit_amount >= 0),
    supplier_credit_remaining NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (supplier_credit_remaining >= 0),
    inventory_value_removed NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (inventory_value_removed >= 0),
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ NULL,
    return_dispatched_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    return_dispatched_at TIMESTAMPTZ NULL,
    return_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    posted_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    posted_at TIMESTAMPTZ NULL,
    reversal_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    cancelled_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    cancelled_at TIMESTAMPTZ NULL,
    cancellation_reason VARCHAR(500) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_debit_notes_tenant_number UNIQUE (tenant_id, dn_number)
);
CREATE INDEX idx_debit_notes_branch_status ON debit_notes (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX idx_debit_notes_supplier ON debit_notes (tenant_id, supplier_id, created_at DESC);
CREATE INDEX idx_debit_notes_bill ON debit_notes (tenant_id, supplier_bill_id);

CREATE TABLE debit_note_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    debit_note_id UUID NOT NULL REFERENCES debit_notes(id) ON DELETE CASCADE,
    product_id UUID NULL REFERENCES products(id) ON DELETE RESTRICT,
    supplier_bill_line_id UUID NULL REFERENCES supplier_bill_lines(id) ON DELETE SET NULL,
    description VARCHAR(255) NOT NULL,
    uom VARCHAR(32) NOT NULL DEFAULT 'PCS',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.0000 CHECK (tax_rate >= 0),
    line_total NUMERIC(19, 4) NOT NULL CHECK (line_total >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_debit_note_lines_dn ON debit_note_lines (tenant_id, debit_note_id);

ALTER TABLE supplier_bills
    ADD COLUMN IF NOT EXISTS debited_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (debited_amount >= 0);

ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN (
        'GRN', 'GRN_REVERSAL', 'PURCHASE_RETURN', 'SALES_DO', 'SALES_RETURN', 'POS_SALE', 'POS_VOID', 'POS_REFUND',
        'OPNAME_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE'
    ));

ALTER TABLE debit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE debit_notes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON debit_notes
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE debit_note_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE debit_note_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON debit_note_lines
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON debit_notes, debit_note_lines
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN (
        'GRN', 'GRN_REVERSAL', 'SALES_DO', 'SALES_RETURN', 'POS_SALE', 'POS_VOID', 'POS_REFUND',
        'OPNAME_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE'
    ));

ALTER TABLE supplier_bills
    DROP COLUMN IF EXISTS debited_amount;

DROP TABLE IF EXISTS debit_note_lines CASCADE;
DROP TABLE IF EXISTS debit_notes CASCADE;
SQL);
    }
};
