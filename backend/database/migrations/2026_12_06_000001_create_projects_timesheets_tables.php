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
-- 0. Ensure PROJECTS exists in platform_modules catalog
INSERT INTO platform_modules (id, code, name, category, description, monthly_price, eligible_tiers, is_active)
VALUES (
    '01950000-0000-7000-8000-000000000705',
    'PROJECTS',
    'Projects & Timesheets',
    'CORE_ADDON',
    'Client projects, milestone deliverables, billable & non-billable timesheets, milestone billing approvals, and project invoicing.',
    350000.0000,
    '["BUSINESS", "ENTERPRISE", "CUSTOM"]'::jsonb,
    TRUE
)
ON CONFLICT (code) DO NOTHING;

-- 1. Projects
CREATE TABLE projects (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    customer_id UUID NULL REFERENCES customers(id) ON DELETE SET NULL,
    sales_order_id UUID NULL REFERENCES sales_orders(id) ON DELETE SET NULL,
    project_code VARCHAR(60) NOT NULL,
    name VARCHAR(180) NOT NULL,
    contract_reference VARCHAR(120) NULL,
    description TEXT NULL,
    budget_hours NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (budget_hours >= 0),
    contract_value NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (contract_value >= 0),
    default_hourly_rate NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (default_hourly_rate >= 0),
    start_date DATE NULL,
    due_date DATE NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PROJECT_ACTIVE'
        CHECK (status IN ('PROJECT_ACTIVE', 'TIMESHEET_SUBMITTED', 'MILESTONE_BILLED', 'INVOICED', 'CLOSED')),
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    closed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    closed_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_projects_tenant_code UNIQUE (tenant_id, project_code)
);
CREATE INDEX idx_projects_tenant_branch_status ON projects (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX idx_projects_customer ON projects (tenant_id, customer_id);

-- 2. Project Team Members & Optional Billing Rate
CREATE TABLE project_members (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_label VARCHAR(80) NOT NULL DEFAULT 'MEMBER',
    hourly_billing_rate NUMERIC(19, 4) NULL CHECK (hourly_billing_rate IS NULL OR hourly_billing_rate >= 0),
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_project_members_project_user UNIQUE (tenant_id, project_id, user_id)
);
CREATE INDEX idx_project_members_project ON project_members (tenant_id, project_id);

-- 3. Project Milestones, Deliverable Proofs, & Billing Lifecycle
CREATE TABLE project_milestones (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_code VARCHAR(60) NOT NULL,
    title VARCHAR(180) NOT NULL,
    description TEXT NULL,
    sequence_no INT NOT NULL DEFAULT 1 CHECK (sequence_no >= 1),
    due_date DATE NULL,
    progress_pct SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
    billing_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (billing_amount >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'IN_PROGRESS', 'DELIVERABLE_UPLOADED', 'BILLING_REQUESTED', 'APPROVED', 'INVOICED')),
    deliverable_file_path VARCHAR(255) NULL,
    deliverable_metadata JSONB NULL,
    deliverable_uploaded_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    deliverable_uploaded_at TIMESTAMPTZ NULL,
    billing_date DATE NULL,
    billing_requested_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    billing_requested_at TIMESTAMPTZ NULL,
    approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ NULL,
    sales_invoice_id UUID NULL REFERENCES sales_invoices(id) ON DELETE SET NULL,
    invoiced_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    invoiced_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_project_milestones_code UNIQUE (tenant_id, project_id, milestone_code)
);
CREATE INDEX idx_project_milestones_project_seq ON project_milestones (tenant_id, project_id, sequence_no);
CREATE INDEX idx_project_milestones_branch_status ON project_milestones (tenant_id, branch_id, status);

-- 4. Project Timesheets (Weekly / Period Header)
CREATE TABLE project_timesheets (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    timesheet_number VARCHAR(60) NOT NULL,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    total_hours NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (total_hours >= 0),
    billable_hours NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (billable_hours >= 0),
    non_billable_hours NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (non_billable_hours >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'BILLED')),
    notes TEXT NULL,
    decision_notes TEXT NULL,
    submitted_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ NULL,
    approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    sales_invoice_id UUID NULL REFERENCES sales_invoices(id) ON DELETE SET NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_project_timesheets_number UNIQUE (tenant_id, timesheet_number),
    CONSTRAINT chk_project_timesheets_period CHECK (period_end >= period_start)
);
CREATE INDEX idx_project_timesheets_branch_status ON project_timesheets (tenant_id, branch_id, status, period_start DESC);
CREATE INDEX idx_project_timesheets_project_status ON project_timesheets (tenant_id, project_id, status);

-- 5. Project Timesheet Daily / Task Entries
CREATE TABLE project_timesheet_entries (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    timesheet_id UUID NOT NULL REFERENCES project_timesheets(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_id UUID NULL REFERENCES project_milestones(id) ON DELETE SET NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_date DATE NOT NULL,
    task_title VARCHAR(180) NOT NULL,
    activity_notes TEXT NOT NULL,
    hours NUMERIC(6, 2) NOT NULL CHECK (hours > 0 AND hours <= 24),
    is_billable BOOLEAN NOT NULL DEFAULT TRUE,
    hourly_rate NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (hourly_rate >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'BILLED')),
    sales_invoice_id UUID NULL REFERENCES sales_invoices(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_project_ts_entries_timesheet_date ON project_timesheet_entries (tenant_id, timesheet_id, work_date);
CREATE INDEX idx_project_ts_entries_branch_date_status ON project_timesheet_entries (tenant_id, branch_id, work_date, status);

-- 6. FORCE ROW LEVEL SECURITY + tenant_isolation_policy
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON projects
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_members FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON project_members
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE project_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_milestones FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON project_milestones
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE project_timesheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_timesheets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON project_timesheets
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE project_timesheet_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_timesheet_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON project_timesheet_entries
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 7. Least-Privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
    projects,
    project_members,
    project_milestones,
    project_timesheets,
    project_timesheet_entries
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS project_timesheet_entries CASCADE;
DROP TABLE IF EXISTS project_timesheets CASCADE;
DROP TABLE IF EXISTS project_milestones CASCADE;
DROP TABLE IF EXISTS project_members CASCADE;
DROP TABLE IF EXISTS projects CASCADE;
SQL);
    }
};
