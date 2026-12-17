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
CREATE TABLE cost_centers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    parent_id UUID NULL REFERENCES cost_centers(id) ON DELETE SET NULL,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(120) NOT NULL,
    center_type VARCHAR(20) NOT NULL DEFAULT 'COST_CENTER' CHECK (center_type IN ('COST_CENTER', 'PROFIT_CENTER')),
    description TEXT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_cost_centers_tenant_code
    ON cost_centers (tenant_id, code);

CREATE INDEX idx_cost_centers_tenant_type_active
    ON cost_centers (tenant_id, center_type, is_active);

ALTER TABLE cost_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_centers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON cost_centers
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON cost_centers
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

CREATE TABLE departments (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    parent_id UUID NULL REFERENCES departments(id) ON DELETE SET NULL,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_departments_tenant_code
    ON departments (tenant_id, code);

CREATE INDEX idx_departments_tenant_active
    ON departments (tenant_id, is_active);

ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON departments
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON departments
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

ALTER TABLE journal_entry_lines
    ADD COLUMN IF NOT EXISTS cost_center_id UUID NULL REFERENCES cost_centers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS department_id UUID NULL REFERENCES departments(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES projects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_jel_tenant_cost_center
    ON journal_entry_lines (tenant_id, cost_center_id);
CREATE INDEX IF NOT EXISTS idx_jel_tenant_department
    ON journal_entry_lines (tenant_id, department_id);
CREATE INDEX IF NOT EXISTS idx_jel_tenant_project
    ON journal_entry_lines (tenant_id, project_id);

ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS cost_center_id UUID NULL REFERENCES cost_centers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS department_id UUID NULL REFERENCES departments(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES projects(id) ON DELETE SET NULL;

ALTER TABLE supplier_bills
    ADD COLUMN IF NOT EXISTS cost_center_id UUID NULL REFERENCES cost_centers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS department_id UUID NULL REFERENCES departments(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES projects(id) ON DELETE SET NULL;

ALTER TABLE payroll_batches
    ADD COLUMN IF NOT EXISTS cost_center_id UUID NULL REFERENCES cost_centers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS department_id UUID NULL REFERENCES departments(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES projects(id) ON DELETE SET NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE payroll_batches
    DROP COLUMN IF EXISTS project_id,
    DROP COLUMN IF EXISTS department_id,
    DROP COLUMN IF EXISTS cost_center_id;

ALTER TABLE supplier_bills
    DROP COLUMN IF EXISTS project_id,
    DROP COLUMN IF EXISTS department_id,
    DROP COLUMN IF EXISTS cost_center_id;

ALTER TABLE sales_invoices
    DROP COLUMN IF EXISTS project_id,
    DROP COLUMN IF EXISTS department_id,
    DROP COLUMN IF EXISTS cost_center_id;

DROP INDEX IF EXISTS idx_jel_tenant_project;
DROP INDEX IF EXISTS idx_jel_tenant_department;
DROP INDEX IF EXISTS idx_jel_tenant_cost_center;

ALTER TABLE journal_entry_lines
    DROP COLUMN IF EXISTS project_id,
    DROP COLUMN IF EXISTS department_id,
    DROP COLUMN IF EXISTS cost_center_id;

DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS cost_centers CASCADE;
SQL);
    }
};
