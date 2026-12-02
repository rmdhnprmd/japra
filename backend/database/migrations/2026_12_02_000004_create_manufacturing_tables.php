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
-- 0. Ensure MANUFACTURING_BOM_WO exists in platform_modules catalog
INSERT INTO platform_modules (id, code, name, category, description, monthly_price, eligible_tiers, is_active)
VALUES (
    '01950000-0000-7000-8000-000000000701',
    'MANUFACTURING_BOM_WO',
    'BOM & Manufacturing Light',
    'CORE_ADDON',
    'Bill of Materials, Work Orders, raw material consumption, finished goods receipt, and automatic WIP/scrap journal costing.',
    350000.0000,
    '["BUSINESS", "ENTERPRISE", "CUSTOM"]'::jsonb,
    TRUE
)
ON CONFLICT (code) DO NOTHING;

-- 1. Manufacturing Bills of Materials (BOM)
CREATE TABLE manufacturing_boms (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    bom_code VARCHAR(60) NOT NULL,
    name VARCHAR(150) NOT NULL,
    finished_product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    output_qty NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (output_qty > 0),
    version INT NOT NULL DEFAULT 1 CHECK (version >= 1),
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('DRAFT', 'ACTIVE', 'ARCHIVED')),
    standard_overhead_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (standard_overhead_cost >= 0),
    standard_labor_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (standard_labor_cost >= 0),
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_mfg_bom_code_version UNIQUE (tenant_id, bom_code, version)
);
CREATE INDEX idx_mfg_boms_tenant_branch ON manufacturing_boms (tenant_id, branch_id, status);
CREATE INDEX idx_mfg_boms_finished_product ON manufacturing_boms (tenant_id, finished_product_id);

-- 2. BOM Component Lines
CREATE TABLE manufacturing_bom_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    bom_id UUID NOT NULL REFERENCES manufacturing_boms(id) ON DELETE CASCADE,
    component_product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    qty_required NUMERIC(19, 4) NOT NULL CHECK (qty_required > 0),
    scrap_pct NUMERIC(7, 4) NOT NULL DEFAULT 0.0000 CHECK (scrap_pct >= 0 AND scrap_pct <= 100),
    notes VARCHAR(255) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_mfg_bom_item_component UNIQUE (tenant_id, bom_id, component_product_id)
);
CREATE INDEX idx_mfg_bom_items_bom ON manufacturing_bom_items (tenant_id, bom_id);

-- 3. Manufacturing Work Orders (Production Orders)
CREATE TABLE manufacturing_work_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    wo_number VARCHAR(60) NOT NULL,
    bom_id UUID NOT NULL REFERENCES manufacturing_boms(id) ON DELETE CASCADE,
    finished_product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    planned_qty NUMERIC(19, 4) NOT NULL CHECK (planned_qty > 0),
    completed_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (completed_qty >= 0),
    scrap_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (scrap_qty >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'RELEASED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    scheduled_date DATE NOT NULL,
    started_at TIMESTAMPTZ NULL,
    completed_at TIMESTAMPTZ NULL,
    total_material_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_overhead_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_labor_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_scrap_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_fg_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    released_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    completed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_mfg_wo_number UNIQUE (tenant_id, wo_number)
);
CREATE INDEX idx_mfg_wo_tenant_branch_status ON manufacturing_work_orders (tenant_id, branch_id, status, created_at DESC);

-- 4. Work Order Raw Material Consumptions
CREATE TABLE manufacturing_wo_consumptions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    work_order_id UUID NOT NULL REFERENCES manufacturing_work_orders(id) ON DELETE CASCADE,
    component_product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    qty_consumed NUMERIC(19, 4) NOT NULL CHECK (qty_consumed > 0),
    unit_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    stock_movement_id UUID NULL REFERENCES stock_movements(id) ON DELETE SET NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    consumed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    consumed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_mfg_wo_consumptions_wo ON manufacturing_wo_consumptions (tenant_id, work_order_id);

-- 5. Work Order Finished Goods Receipts & Scrap Outputs
CREATE TABLE manufacturing_wo_outputs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    work_order_id UUID NOT NULL REFERENCES manufacturing_work_orders(id) ON DELETE CASCADE,
    finished_product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    good_qty NUMERIC(19, 4) NOT NULL CHECK (good_qty >= 0),
    scrap_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (scrap_qty >= 0),
    unit_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    fg_total_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    scrap_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    overhead_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    labor_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    stock_movement_id UUID NULL REFERENCES stock_movements(id) ON DELETE SET NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    received_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_mfg_wo_outputs_wo ON manufacturing_wo_outputs (tenant_id, work_order_id);

-- 6. FORCE ROW LEVEL SECURITY + tenant_isolation_policy
ALTER TABLE manufacturing_boms ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturing_boms FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON manufacturing_boms
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE manufacturing_bom_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturing_bom_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON manufacturing_bom_items
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE manufacturing_work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturing_work_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON manufacturing_work_orders
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE manufacturing_wo_consumptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturing_wo_consumptions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON manufacturing_wo_consumptions
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE manufacturing_wo_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturing_wo_outputs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON manufacturing_wo_outputs
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 7. Least-Privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
    manufacturing_boms,
    manufacturing_bom_items,
    manufacturing_work_orders,
    manufacturing_wo_consumptions,
    manufacturing_wo_outputs
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS manufacturing_wo_outputs CASCADE;
DROP TABLE IF EXISTS manufacturing_wo_consumptions CASCADE;
DROP TABLE IF EXISTS manufacturing_work_orders CASCADE;
DROP TABLE IF EXISTS manufacturing_bom_items CASCADE;
DROP TABLE IF EXISTS manufacturing_boms CASCADE;
SQL);
    }
};
