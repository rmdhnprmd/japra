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
ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS inventory_valuation_method VARCHAR(20) NOT NULL DEFAULT 'AVCO'
        CHECK (inventory_valuation_method IN ('AVCO', 'FIFO', 'STANDARD'));

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS valuation_method VARCHAR(20) NULL
        CHECK (valuation_method IS NULL OR valuation_method IN ('AVCO', 'FIFO', 'STANDARD')),
    ADD COLUMN IF NOT EXISTS standard_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000
        CHECK (standard_cost >= 0);

CREATE TABLE inventory_cost_layers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    batch_id UUID NULL REFERENCES inventory_batches(id) ON DELETE SET NULL,
    bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    source_type VARCHAR(40) NOT NULL,
    source_id UUID NOT NULL,
    source_line_id UUID NULL,
    received_at TIMESTAMPTZ NOT NULL,
    qty_original NUMERIC(19, 4) NOT NULL CHECK (qty_original > 0),
    qty_remaining NUMERIC(19, 4) NOT NULL CHECK (qty_remaining >= 0),
    unit_cost NUMERIC(19, 4) NOT NULL CHECK (unit_cost >= 0),
    landed_cost_added NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'EXHAUSTED', 'REVERSED')),
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_inventory_cost_layers_fifo
    ON inventory_cost_layers (tenant_id, branch_id, product_id, status, received_at ASC, created_at ASC, id ASC);

CREATE INDEX idx_inventory_cost_layers_source
    ON inventory_cost_layers (tenant_id, source_type, source_id);

ALTER TABLE inventory_cost_layers ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_cost_layers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON inventory_cost_layers
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON inventory_cost_layers
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

ALTER TABLE stock_movements
    ADD COLUMN IF NOT EXISTS valuation_method VARCHAR(20) NULL;

ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN (
        'GRN', 'GRN_REVERSAL', 'PURCHASE_RETURN', 'SALES_DO', 'SALES_RETURN', 'POS_SALE', 'POS_VOID', 'POS_REFUND',
        'OPNAME_ADJ', 'STOCK_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE',
        'LANDED_COST', 'STANDARD_REVAL'
    ));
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
        'OPNAME_ADJ', 'STOCK_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE'
    ));

ALTER TABLE stock_movements
    DROP COLUMN IF EXISTS valuation_method;

DROP TABLE IF EXISTS inventory_cost_layers CASCADE;

ALTER TABLE products
    DROP COLUMN IF EXISTS standard_cost,
    DROP COLUMN IF EXISTS valuation_method;

ALTER TABLE tenants
    DROP COLUMN IF EXISTS inventory_valuation_method;
SQL);
    }
};
