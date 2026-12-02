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
-- 0. Ensure WAREHOUSE_ADVANCED exists in platform_modules catalog
INSERT INTO platform_modules (id, code, name, category, description, monthly_price, eligible_tiers, is_active)
VALUES (
    '01950000-0000-7000-8000-000000000703',
    'WAREHOUSE_ADVANCED',
    'Warehouse Advanced (Batch / Expiry / Bin)',
    'CORE_ADDON',
    'Lot and batch tracking, FEFO/FIFO allocation engine, expiry alert dashboard, and warehouse bin/rack location management.',
    300000.0000,
    '["BUSINESS", "ENTERPRISE", "CUSTOM"]'::jsonb,
    TRUE
)
ON CONFLICT (code) DO NOTHING;

-- 1. Optional batch/expiry tracking flag on products
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS track_batch_expiry BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Warehouse Bins / Rack Locations (branch-scoped)
CREATE TABLE warehouse_bins (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    bin_code VARCHAR(40) NOT NULL,
    name VARCHAR(120) NOT NULL,
    zone VARCHAR(40) NULL,
    aisle VARCHAR(30) NULL,
    rack VARCHAR(30) NULL,
    level VARCHAR(30) NULL,
    capacity_qty NUMERIC(19, 4) NULL CHECK (capacity_qty IS NULL OR capacity_qty >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_warehouse_bin_code UNIQUE (tenant_id, branch_id, bin_code)
);
CREATE INDEX idx_warehouse_bins_branch_active ON warehouse_bins (tenant_id, branch_id, is_active, bin_code);

-- 3. Inventory Batches / Lots
CREATE TABLE inventory_batches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    batch_number VARCHAR(64) NOT NULL,
    manufactured_date DATE NULL,
    expiry_date DATE NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    qty_initial NUMERIC(19, 4) NOT NULL CHECK (qty_initial >= 0),
    qty_on_hand NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (qty_on_hand >= 0),
    qty_reserved NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (qty_reserved >= 0),
    unit_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (unit_cost >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'QUARANTINE', 'EXPIRED', 'DEPLETED')),
    source_type VARCHAR(30) NOT NULL DEFAULT 'MANUAL' CHECK (source_type IN ('GRN', 'MFG_FG', 'TRANSFER_IN', 'MANUAL')),
    source_id UUID NULL,
    notes VARCHAR(500) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_inventory_batch_number UNIQUE (tenant_id, branch_id, product_id, batch_number)
);
CREATE INDEX idx_inventory_batches_fefo ON inventory_batches (tenant_id, branch_id, product_id, status, expiry_date ASC NULLS LAST, received_at ASC);
CREATE INDEX idx_inventory_batches_expiry ON inventory_batches (tenant_id, expiry_date ASC NULLS LAST, status);
CREATE INDEX idx_inventory_batches_bin ON inventory_batches (tenant_id, bin_id);

-- 4. Inventory Batch Movements (append-only audit trail)
CREATE TABLE inventory_batch_movements (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    batch_id UUID NOT NULL REFERENCES inventory_batches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    movement_type VARCHAR(24) NOT NULL CHECK (movement_type IN ('IN', 'OUT', 'BIN_TRANSFER', 'ADJUST', 'EXPIRE_WRITE_OFF')),
    allocation_strategy VARCHAR(12) NULL CHECK (allocation_strategy IS NULL OR allocation_strategy IN ('FEFO', 'FIFO', 'MANUAL')),
    from_bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    to_bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    qty_delta NUMERIC(19, 4) NOT NULL,
    balance_after NUMERIC(19, 4) NOT NULL CHECK (balance_after >= 0),
    reference_type VARCHAR(30) NULL,
    reference_id UUID NULL,
    notes VARCHAR(500) NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_inventory_batch_movements_batch ON inventory_batch_movements (tenant_id, batch_id, created_at DESC);
CREATE INDEX idx_inventory_batch_movements_branch ON inventory_batch_movements (tenant_id, branch_id, created_at DESC);

-- 5. FORCE ROW LEVEL SECURITY + tenant_isolation_policy
ALTER TABLE warehouse_bins ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouse_bins FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON warehouse_bins
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE inventory_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_batches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON inventory_batches
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE inventory_batch_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_batch_movements FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON inventory_batch_movements
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 6. Least-Privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
    warehouse_bins,
    inventory_batches,
    inventory_batch_movements
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS inventory_batch_movements CASCADE;
DROP TABLE IF EXISTS inventory_batches CASCADE;
DROP TABLE IF EXISTS warehouse_bins CASCADE;
ALTER TABLE products DROP COLUMN IF EXISTS track_batch_expiry;
SQL);
    }
};
