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
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS unit_weight_kg NUMERIC(12, 4) NOT NULL DEFAULT 0.0000
        CHECK (unit_weight_kg >= 0);

CREATE TABLE landed_cost_vouchers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    voucher_number VARCHAR(60) NOT NULL,
    voucher_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'POSTED', 'CANCELLED')),
    allocation_method VARCHAR(20) NOT NULL
        CHECK (allocation_method IN ('BY_VALUE', 'BY_QTY', 'BY_WEIGHT', 'EQUAL')),
    supplier_bill_id UUID NULL REFERENCES supplier_bills(id) ON DELETE SET NULL,
    expense_coa_id UUID NULL REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1.000000,
    foreign_total_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (foreign_total_cost >= 0),
    total_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (total_cost >= 0),
    cost_center_id UUID NULL REFERENCES cost_centers(id) ON DELETE SET NULL,
    department_id UUID NULL REFERENCES departments(id) ON DELETE SET NULL,
    project_id UUID NULL REFERENCES projects(id) ON DELETE SET NULL,
    cost_components_json JSONB NULL,
    notes TEXT NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    posted_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    posted_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_landed_cost_vouchers_number UNIQUE (tenant_id, voucher_number)
);

CREATE INDEX idx_landed_cost_vouchers_branch_status
    ON landed_cost_vouchers (tenant_id, branch_id, status, voucher_date DESC);

ALTER TABLE landed_cost_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE landed_cost_vouchers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON landed_cost_vouchers
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON landed_cost_vouchers
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

CREATE TABLE landed_cost_voucher_grns (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    landed_cost_voucher_id UUID NOT NULL REFERENCES landed_cost_vouchers(id) ON DELETE CASCADE,
    goods_received_note_id UUID NOT NULL REFERENCES goods_received_notes(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_lcv_grn_pair UNIQUE (landed_cost_voucher_id, goods_received_note_id)
);

CREATE INDEX idx_lcv_grns_voucher
    ON landed_cost_voucher_grns (tenant_id, landed_cost_voucher_id);

ALTER TABLE landed_cost_voucher_grns ENABLE ROW LEVEL SECURITY;
ALTER TABLE landed_cost_voucher_grns FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON landed_cost_voucher_grns
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON landed_cost_voucher_grns
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

CREATE TABLE landed_cost_allocations (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    landed_cost_voucher_id UUID NOT NULL REFERENCES landed_cost_vouchers(id) ON DELETE CASCADE,
    goods_received_note_id UUID NOT NULL REFERENCES goods_received_notes(id) ON DELETE RESTRICT,
    goods_received_note_line_id UUID NOT NULL REFERENCES goods_received_note_lines(id) ON DELETE RESTRICT,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    base_qty NUMERIC(19, 4) NOT NULL,
    remaining_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    sold_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    weight_basis NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    value_basis NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    allocated_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    inventory_capitalized_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    cogs_adjustment_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    variance_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    unit_cost_increment NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_landed_cost_allocations_voucher
    ON landed_cost_allocations (tenant_id, landed_cost_voucher_id);

CREATE INDEX idx_landed_cost_allocations_grn_line
    ON landed_cost_allocations (tenant_id, goods_received_note_line_id);

ALTER TABLE landed_cost_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE landed_cost_allocations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON landed_cost_allocations
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON landed_cost_allocations
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS landed_cost_allocations CASCADE;
DROP TABLE IF EXISTS landed_cost_voucher_grns CASCADE;
DROP TABLE IF EXISTS landed_cost_vouchers CASCADE;

ALTER TABLE products
    DROP COLUMN IF EXISTS unit_weight_kg;
SQL);
    }
};
