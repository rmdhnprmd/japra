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
CREATE TABLE stock_adjustments (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    adjustment_number VARCHAR(60) NOT NULL,
    adjustment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    reason_code VARCHAR(30) NOT NULL
        CHECK (reason_code IN ('DAMAGED', 'EXPIRED', 'SHRINKAGE', 'INTERNAL_USE', 'SAMPLE', 'FOUND')),
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'CANCELLED')),
    total_value_impact NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ NULL,
    approved_at TIMESTAMPTZ NULL,
    cancelled_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_stock_adjustments_tenant_number UNIQUE (tenant_id, adjustment_number)
);
CREATE INDEX idx_stock_adjustments_tenant_branch_status
    ON stock_adjustments (tenant_id, branch_id, status, created_at DESC);

CREATE TABLE stock_adjustment_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    stock_adjustment_id UUID NOT NULL REFERENCES stock_adjustments(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    qty_delta NUMERIC(19, 4) NOT NULL CHECK (qty_delta <> 0),
    unit_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (unit_cost >= 0),
    value_impact NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_stock_adjustment_lines_adj
    ON stock_adjustment_lines (tenant_id, stock_adjustment_id);

ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN (
        'GRN', 'GRN_REVERSAL', 'PURCHASE_RETURN', 'SALES_DO', 'SALES_RETURN', 'POS_SALE', 'POS_VOID', 'POS_REFUND',
        'OPNAME_ADJ', 'STOCK_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE'
    ));

ALTER TABLE stock_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_adjustments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON stock_adjustments
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE stock_adjustment_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_adjustment_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON stock_adjustment_lines
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON stock_adjustments, stock_adjustment_lines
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
        'GRN', 'GRN_REVERSAL', 'PURCHASE_RETURN', 'SALES_DO', 'SALES_RETURN', 'POS_SALE', 'POS_VOID', 'POS_REFUND',
        'OPNAME_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE'
    ));

DROP TABLE IF EXISTS stock_adjustment_lines CASCADE;
DROP TABLE IF EXISTS stock_adjustments CASCADE;
SQL);
    }
};
