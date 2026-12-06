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
-- 0. Ensure ASSET_MAINTENANCE exists in platform_modules catalog
INSERT INTO platform_modules (id, code, name, category, description, monthly_price, eligible_tiers, is_active)
VALUES (
    '01950000-0000-7000-8000-000000000706',
    'ASSET_MAINTENANCE',
    'Asset & Maintenance',
    'CORE_ADDON',
    'Fixed asset physical register, asset tag barcodes, preventive maintenance schedules and service tickets, straight-line monthly depreciation, and multi-tier asset disposal.',
    350000.0000,
    '["BUSINESS", "ENTERPRISE", "CUSTOM"]'::jsonb,
    TRUE
)
ON CONFLICT (code) DO NOTHING;

-- 1. Fixed Assets Register
CREATE TABLE fixed_assets (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    asset_code VARCHAR(60) NOT NULL,
    asset_tag VARCHAR(80) NOT NULL,
    name VARCHAR(180) NOT NULL,
    category VARCHAR(80) NOT NULL DEFAULT 'EQUIPMENT',
    location_label VARCHAR(150) NULL,
    serial_number VARCHAR(120) NULL,
    acquisition_date DATE NOT NULL,
    in_service_date DATE NULL,
    acquisition_cost NUMERIC(19, 4) NOT NULL CHECK (acquisition_cost > 0),
    salvage_value NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (salvage_value >= 0),
    useful_life_months INT NOT NULL CHECK (useful_life_months > 0),
    depreciation_method VARCHAR(30) NOT NULL DEFAULT 'STRAIGHT_LINE'
        CHECK (depreciation_method IN ('STRAIGHT_LINE')),
    accumulated_depreciation NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (accumulated_depreciation >= 0),
    net_book_value NUMERIC(19, 4) NOT NULL CHECK (net_book_value >= 0),
    last_depreciated_period CHAR(7) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ASSET_REGISTERED'
        CHECK (status IN ('ASSET_REGISTERED', 'IN_SERVICE', 'MAINTENANCE_SCHEDULED', 'DEPRECIATED', 'DISPOSED')),
    supplier_id UUID NULL REFERENCES suppliers(id) ON DELETE SET NULL,
    supplier_bill_id UUID NULL REFERENCES supplier_bills(id) ON DELETE SET NULL,
    acquisition_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ NULL,
    disposed_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_fixed_assets_tenant_code UNIQUE (tenant_id, asset_code),
    CONSTRAINT uq_fixed_assets_tenant_tag UNIQUE (tenant_id, asset_tag),
    CONSTRAINT chk_fixed_assets_salvage_le_cost CHECK (salvage_value <= acquisition_cost)
);
CREATE INDEX idx_fixed_assets_tenant_branch_status ON fixed_assets (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX idx_fixed_assets_tag ON fixed_assets (tenant_id, asset_tag);

-- 2. Preventive Maintenance Schedules
CREATE TABLE asset_maintenance_schedules (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    asset_id UUID NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
    schedule_code VARCHAR(60) NOT NULL,
    title VARCHAR(180) NOT NULL,
    maintenance_type VARCHAR(30) NOT NULL DEFAULT 'PREVENTIVE'
        CHECK (maintenance_type IN ('PREVENTIVE', 'INSPECTION', 'CALIBRATION')),
    interval_days INT NOT NULL CHECK (interval_days > 0),
    next_due_date DATE NOT NULL,
    last_performed_date DATE NULL,
    estimated_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (estimated_cost >= 0),
    vendor_name VARCHAR(150) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED')),
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_asset_maint_schedules_code UNIQUE (tenant_id, schedule_code)
);
CREATE INDEX idx_asset_maint_schedules_asset ON asset_maintenance_schedules (tenant_id, asset_id, next_due_date);
CREATE INDEX idx_asset_maint_schedules_branch_status ON asset_maintenance_schedules (tenant_id, branch_id, status, next_due_date);

-- 3. Asset Maintenance & Repair Tickets
CREATE TABLE asset_maintenance_tickets (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    asset_id UUID NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
    schedule_id UUID NULL REFERENCES asset_maintenance_schedules(id) ON DELETE SET NULL,
    ticket_number VARCHAR(60) NOT NULL,
    title VARCHAR(180) NOT NULL,
    issue_description TEXT NULL,
    maintenance_type VARCHAR(30) NOT NULL DEFAULT 'CORRECTIVE'
        CHECK (maintenance_type IN ('PREVENTIVE', 'CORRECTIVE', 'EMERGENCY')),
    scheduled_date DATE NOT NULL,
    completed_date DATE NULL,
    vendor_name VARCHAR(150) NULL,
    estimated_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (estimated_cost >= 0),
    actual_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (actual_cost >= 0),
    settlement_coa_code VARCHAR(30) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'SCHEDULED', 'PENDING_APPROVAL', 'APPROVED', 'COMPLETED', 'CANCELLED')),
    previous_asset_status VARCHAR(30) NULL,
    approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ NULL,
    completed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    completed_at TIMESTAMPTZ NULL,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_asset_maint_tickets_number UNIQUE (tenant_id, ticket_number)
);
CREATE INDEX idx_asset_maint_tickets_branch_status ON asset_maintenance_tickets (tenant_id, branch_id, status, scheduled_date);
CREATE INDEX idx_asset_maint_tickets_asset ON asset_maintenance_tickets (tenant_id, asset_id);

-- 4. Monthly Depreciation Runs
CREATE TABLE asset_depreciation_runs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    run_number VARCHAR(60) NOT NULL,
    period_year_month CHAR(7) NOT NULL,
    posting_date DATE NOT NULL,
    asset_count INT NOT NULL DEFAULT 0 CHECK (asset_count >= 0),
    total_depreciation_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (total_depreciation_amount >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'VERIFIED_POSTED')),
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ NULL,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_asset_dep_runs_number UNIQUE (tenant_id, run_number),
    CONSTRAINT uq_asset_dep_runs_period UNIQUE (tenant_id, branch_id, period_year_month)
);
CREATE INDEX idx_asset_dep_runs_branch_period ON asset_depreciation_runs (tenant_id, branch_id, period_year_month DESC);

-- 5. Asset Depreciation Lines (unique per tenant, branch, asset, YYYY-MM)
CREATE TABLE asset_depreciation_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    run_id UUID NOT NULL REFERENCES asset_depreciation_runs(id) ON DELETE CASCADE,
    asset_id UUID NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
    period_year_month CHAR(7) NOT NULL,
    opening_accumulated_depreciation NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (opening_accumulated_depreciation >= 0),
    depreciation_amount NUMERIC(19, 4) NOT NULL CHECK (depreciation_amount >= 0),
    closing_accumulated_depreciation NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (closing_accumulated_depreciation >= 0),
    closing_net_book_value NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (closing_net_book_value >= 0),
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_asset_dep_lines_asset_period UNIQUE (tenant_id, branch_id, asset_id, period_year_month)
);
CREATE INDEX idx_asset_dep_lines_run ON asset_depreciation_lines (tenant_id, run_id);
CREATE INDEX idx_asset_dep_lines_asset ON asset_depreciation_lines (tenant_id, asset_id, period_year_month DESC);

-- 6. Asset Disposals
CREATE TABLE asset_disposals (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    asset_id UUID NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
    disposal_number VARCHAR(60) NOT NULL,
    disposal_reason VARCHAR(30) NOT NULL CHECK (disposal_reason IN ('SCRAPPED', 'SOLD', 'LOST')),
    disposal_date DATE NOT NULL,
    disposal_proceeds NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (disposal_proceeds >= 0),
    settlement_coa_code VARCHAR(30) NULL,
    acquisition_cost_snapshot NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (acquisition_cost_snapshot >= 0),
    accumulated_depreciation_snapshot NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (accumulated_depreciation_snapshot >= 0),
    book_value_at_disposal NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (book_value_at_disposal >= 0),
    gain_loss_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'BOOK_VALUE_VERIFIED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
    notes TEXT NULL,
    verification_notes TEXT NULL,
    decision_notes TEXT NULL,
    requested_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ NULL,
    approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_asset_disposals_number UNIQUE (tenant_id, disposal_number)
);
CREATE INDEX idx_asset_disposals_branch_status ON asset_disposals (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX idx_asset_disposals_asset ON asset_disposals (tenant_id, asset_id);

-- 7. FORCE ROW LEVEL SECURITY + tenant_isolation_policy
ALTER TABLE fixed_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE fixed_assets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON fixed_assets
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE asset_maintenance_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_maintenance_schedules FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON asset_maintenance_schedules
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE asset_maintenance_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_maintenance_tickets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON asset_maintenance_tickets
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE asset_depreciation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_depreciation_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON asset_depreciation_runs
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE asset_depreciation_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_depreciation_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON asset_depreciation_lines
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE asset_disposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_disposals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON asset_disposals
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 8. Least-Privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
    fixed_assets,
    asset_maintenance_schedules,
    asset_maintenance_tickets,
    asset_depreciation_runs,
    asset_depreciation_lines,
    asset_disposals
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS asset_disposals CASCADE;
DROP TABLE IF EXISTS asset_depreciation_lines CASCADE;
DROP TABLE IF EXISTS asset_depreciation_runs CASCADE;
DROP TABLE IF EXISTS asset_maintenance_tickets CASCADE;
DROP TABLE IF EXISTS asset_maintenance_schedules CASCADE;
DROP TABLE IF EXISTS fixed_assets CASCADE;
SQL);
    }
};
