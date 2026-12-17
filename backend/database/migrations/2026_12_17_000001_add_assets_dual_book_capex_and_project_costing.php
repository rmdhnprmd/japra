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
-- 1. Unlock fixed_assets.depreciation_method for DECLINING_BALANCE & UNITS_OF_PRODUCTION + add Dual-Book Fiscal & CapEx source columns
DO $$
DECLARE
    c RECORD;
BEGIN
    FOR c IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'fixed_assets'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%depreciation_method%'
    LOOP
        EXECUTE format('ALTER TABLE fixed_assets DROP CONSTRAINT %I', c.conname);
    END LOOP;
END $$;

ALTER TABLE fixed_assets
    ADD CONSTRAINT chk_fixed_assets_depreciation_method
        CHECK (depreciation_method IN ('STRAIGHT_LINE', 'DECLINING_BALANCE', 'UNITS_OF_PRODUCTION'));

ALTER TABLE fixed_assets
    ADD COLUMN IF NOT EXISTS total_units NUMERIC(19, 4) NULL CHECK (total_units IS NULL OR total_units > 0),
    ADD COLUMN IF NOT EXISTS units_produced_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (units_produced_total >= 0),
    ADD COLUMN IF NOT EXISTS fiscal_group VARCHAR(30) NULL
        CHECK (fiscal_group IS NULL OR fiscal_group IN ('KEL_1', 'KEL_2', 'KEL_3', 'KEL_4', 'BANGUNAN_PERMANEN', 'BANGUNAN_NON_PERMANEN')),
    ADD COLUMN IF NOT EXISTS fiscal_depreciation_method VARCHAR(30) NULL
        CHECK (fiscal_depreciation_method IS NULL OR fiscal_depreciation_method IN ('FISCAL_STRAIGHT_LINE', 'FISCAL_DECLINING_BALANCE')),
    ADD COLUMN IF NOT EXISTS fiscal_useful_life_years INT NULL CHECK (fiscal_useful_life_years IS NULL OR fiscal_useful_life_years > 0),
    ADD COLUMN IF NOT EXISTS fiscal_rate NUMERIC(6, 4) NULL CHECK (fiscal_rate IS NULL OR (fiscal_rate > 0 AND fiscal_rate <= 1)),
    ADD COLUMN IF NOT EXISTS fiscal_accumulated_depreciation NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (fiscal_accumulated_depreciation >= 0),
    ADD COLUMN IF NOT EXISTS fiscal_net_book_value NUMERIC(19, 4) NULL CHECK (fiscal_net_book_value IS NULL OR fiscal_net_book_value >= 0),
    ADD COLUMN IF NOT EXISTS supplier_bill_line_id UUID NULL REFERENCES supplier_bill_lines(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS purchase_order_id UUID NULL REFERENCES purchase_orders(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS purchase_order_line_id UUID NULL REFERENCES purchase_order_lines(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_fixed_assets_tenant_bill_line
    ON fixed_assets (tenant_id, supplier_bill_line_id)
    WHERE supplier_bill_line_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fixed_assets_supplier_bill
    ON fixed_assets (tenant_id, supplier_bill_id);

ALTER TABLE asset_depreciation_lines
    ADD COLUMN IF NOT EXISTS units_produced NUMERIC(19, 4) NULL CHECK (units_produced IS NULL OR units_produced >= 0);

-- 2. Asset Fiscal Schedules (UU PPh Pasal 11 Dual-Book Ledger)
CREATE TABLE asset_fiscal_schedules (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    asset_id UUID NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
    fiscal_year INT NOT NULL CHECK (fiscal_year BETWEEN 1990 AND 2200),
    year_index INT NOT NULL CHECK (year_index >= 1),
    fiscal_group VARCHAR(30) NOT NULL
        CHECK (fiscal_group IN ('KEL_1', 'KEL_2', 'KEL_3', 'KEL_4', 'BANGUNAN_PERMANEN', 'BANGUNAN_NON_PERMANEN')),
    fiscal_method VARCHAR(30) NOT NULL
        CHECK (fiscal_method IN ('FISCAL_STRAIGHT_LINE', 'FISCAL_DECLINING_BALANCE')),
    fiscal_rate NUMERIC(6, 4) NOT NULL CHECK (fiscal_rate > 0 AND fiscal_rate <= 1),
    opening_fiscal_nbv NUMERIC(19, 4) NOT NULL CHECK (opening_fiscal_nbv >= 0),
    fiscal_depreciation_amount NUMERIC(19, 4) NOT NULL CHECK (fiscal_depreciation_amount >= 0),
    closing_fiscal_accumulated NUMERIC(19, 4) NOT NULL CHECK (closing_fiscal_accumulated >= 0),
    closing_fiscal_nbv NUMERIC(19, 4) NOT NULL CHECK (closing_fiscal_nbv >= 0),
    commercial_depreciation_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (commercial_depreciation_amount >= 0),
    fiscal_correction_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    correction_type VARCHAR(20) NOT NULL DEFAULT 'NONE' CHECK (correction_type IN ('POSITIVE', 'NEGATIVE', 'NONE')),
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_asset_fiscal_schedules_asset_year UNIQUE (tenant_id, asset_id, fiscal_year)
);

CREATE INDEX idx_asset_fiscal_schedules_tenant_year
    ON asset_fiscal_schedules (tenant_id, branch_id, fiscal_year);

ALTER TABLE asset_fiscal_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_fiscal_schedules FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON asset_fiscal_schedules
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON asset_fiscal_schedules
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

-- 3. Purchasing CapEx flags & Project FK links (L2-AST-02 & L2-PRJ-01)
ALTER TABLE purchase_orders
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES projects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_purchase_orders_tenant_project
    ON purchase_orders (tenant_id, project_id);

ALTER TABLE purchase_order_lines
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS line_category VARCHAR(30) NOT NULL DEFAULT 'INVENTORY'
        CHECK (line_category IN ('INVENTORY', 'EXPENSE', 'ASSET_CAPEX')),
    ADD COLUMN IF NOT EXISTS is_asset_capex BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS capex_asset_coa_code VARCHAR(30) NULL;

CREATE INDEX IF NOT EXISTS idx_po_lines_tenant_project
    ON purchase_order_lines (tenant_id, project_id);

CREATE INDEX IF NOT EXISTS idx_supplier_bills_tenant_project
    ON supplier_bills (tenant_id, project_id);

ALTER TABLE supplier_bill_lines
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS line_category VARCHAR(30) NOT NULL DEFAULT 'INVENTORY'
        CHECK (line_category IN ('INVENTORY', 'EXPENSE', 'ASSET_CAPEX')),
    ADD COLUMN IF NOT EXISTS is_asset_capex BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS capex_asset_coa_code VARCHAR(30) NULL;

CREATE INDEX IF NOT EXISTS idx_supplier_bill_lines_tenant_project
    ON supplier_bill_lines (tenant_id, project_id);

-- 4. Project Monetary Cost Budget & Internal Cost Rate (L2-PRJ-01)
ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS cost_budget_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (cost_budget_amount >= 0);

ALTER TABLE project_members
    ADD COLUMN IF NOT EXISTS cost_rate_per_hour NUMERIC(19, 4) NULL CHECK (cost_rate_per_hour IS NULL OR cost_rate_per_hour >= 0);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE project_members
    DROP COLUMN IF EXISTS cost_rate_per_hour;

ALTER TABLE projects
    DROP COLUMN IF EXISTS cost_budget_amount;

DROP INDEX IF EXISTS idx_supplier_bill_lines_tenant_project;
ALTER TABLE supplier_bill_lines
    DROP COLUMN IF EXISTS capex_asset_coa_code,
    DROP COLUMN IF EXISTS is_asset_capex,
    DROP COLUMN IF EXISTS line_category,
    DROP COLUMN IF EXISTS project_id;

DROP INDEX IF EXISTS idx_supplier_bills_tenant_project;

DROP INDEX IF EXISTS idx_po_lines_tenant_project;
ALTER TABLE purchase_order_lines
    DROP COLUMN IF EXISTS capex_asset_coa_code,
    DROP COLUMN IF EXISTS is_asset_capex,
    DROP COLUMN IF EXISTS line_category,
    DROP COLUMN IF EXISTS project_id;

DROP INDEX IF EXISTS idx_purchase_orders_tenant_project;
ALTER TABLE purchase_orders
    DROP COLUMN IF EXISTS project_id;

DROP TABLE IF EXISTS asset_fiscal_schedules CASCADE;

ALTER TABLE asset_depreciation_lines
    DROP COLUMN IF EXISTS units_produced;

DROP INDEX IF EXISTS idx_fixed_assets_supplier_bill;
DROP INDEX IF EXISTS uq_fixed_assets_tenant_bill_line;

ALTER TABLE fixed_assets
    DROP COLUMN IF EXISTS purchase_order_line_id,
    DROP COLUMN IF EXISTS purchase_order_id,
    DROP COLUMN IF EXISTS supplier_bill_line_id,
    DROP COLUMN IF EXISTS fiscal_net_book_value,
    DROP COLUMN IF EXISTS fiscal_accumulated_depreciation,
    DROP COLUMN IF EXISTS fiscal_rate,
    DROP COLUMN IF EXISTS fiscal_useful_life_years,
    DROP COLUMN IF EXISTS fiscal_depreciation_method,
    DROP COLUMN IF EXISTS fiscal_group,
    DROP COLUMN IF EXISTS units_produced_total,
    DROP COLUMN IF EXISTS total_units;

UPDATE fixed_assets
SET depreciation_method = 'STRAIGHT_LINE'
WHERE depreciation_method <> 'STRAIGHT_LINE';

ALTER TABLE fixed_assets
    DROP CONSTRAINT IF EXISTS chk_fixed_assets_depreciation_method;

ALTER TABLE fixed_assets
    ADD CONSTRAINT fixed_assets_depreciation_method_check
        CHECK (depreciation_method IN ('STRAIGHT_LINE'));
SQL);
    }
};
