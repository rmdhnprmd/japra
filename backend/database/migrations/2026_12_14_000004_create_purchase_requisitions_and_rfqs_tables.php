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
CREATE TABLE purchase_requisitions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pr_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'CONVERTED', 'CANCELLED')),
    priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL'
        CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    needed_by_date DATE NULL,
    estimated_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (estimated_total >= 0),
    department_or_cost_center VARCHAR(120) NULL,
    justification TEXT NULL,
    notes TEXT NULL,
    requested_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    requester_signature TEXT NULL,
    requester_signed_at TIMESTAMPTZ NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approver_signature TEXT NULL,
    approved_at TIMESTAMPTZ NULL,
    submitted_at TIMESTAMPTZ NULL,
    converted_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_purchase_requisitions_tenant_number UNIQUE (tenant_id, pr_number)
);
CREATE INDEX idx_pr_tenant_branch_status ON purchase_requisitions (tenant_id, branch_id, status, created_at DESC);

CREATE TABLE purchase_requisition_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    purchase_requisition_id UUID NOT NULL REFERENCES purchase_requisitions(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    qty_requested NUMERIC(19, 4) NOT NULL CHECK (qty_requested > 0),
    estimated_unit_price NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (estimated_unit_price >= 0),
    estimated_line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (estimated_line_total >= 0),
    preferred_supplier_id UUID NULL REFERENCES suppliers(id) ON DELETE SET NULL,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_pr_lines_pr ON purchase_requisition_lines (tenant_id, purchase_requisition_id);

CREATE TABLE purchase_rfqs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    purchase_requisition_id UUID NULL REFERENCES purchase_requisitions(id) ON DELETE SET NULL,
    rfq_number VARCHAR(60) NOT NULL,
    title VARCHAR(160) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'OPEN', 'EVALUATING', 'AWARDED', 'CANCELLED')),
    submission_deadline DATE NULL,
    awarded_supplier_id UUID NULL REFERENCES suppliers(id) ON DELETE SET NULL,
    awarded_purchase_order_id UUID NULL REFERENCES purchase_orders(id) ON DELETE SET NULL,
    awarded_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    awarded_at TIMESTAMPTZ NULL,
    award_reason TEXT NULL,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_purchase_rfqs_tenant_number UNIQUE (tenant_id, rfq_number)
);
CREATE INDEX idx_rfq_tenant_branch_status ON purchase_rfqs (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX idx_rfq_tenant_pr ON purchase_rfqs (tenant_id, purchase_requisition_id);

CREATE TABLE purchase_rfq_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    purchase_rfq_id UUID NOT NULL REFERENCES purchase_rfqs(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    qty_requested NUMERIC(19, 4) NOT NULL CHECK (qty_requested > 0),
    target_unit_price NUMERIC(19, 4) NULL CHECK (target_unit_price IS NULL OR target_unit_price >= 0),
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_rfq_lines_rfq ON purchase_rfq_lines (tenant_id, purchase_rfq_id);

CREATE TABLE purchase_rfq_vendors (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    purchase_rfq_id UUID NOT NULL REFERENCES purchase_rfqs(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    quote_status VARCHAR(20) NOT NULL DEFAULT 'INVITED'
        CHECK (quote_status IN ('INVITED', 'QUOTED', 'DECLINED', 'AWARDED')),
    quote_reference VARCHAR(120) NULL,
    quoted_total NUMERIC(19, 4) NULL CHECK (quoted_total IS NULL OR quoted_total >= 0),
    lead_time_days INTEGER NULL CHECK (lead_time_days IS NULL OR lead_time_days >= 0),
    payment_terms_notes VARCHAR(160) NULL,
    valid_until DATE NULL,
    quoted_at TIMESTAMPTZ NULL,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_rfq_vendors_pair UNIQUE (purchase_rfq_id, supplier_id)
);
CREATE INDEX idx_rfq_vendors_rfq ON purchase_rfq_vendors (tenant_id, purchase_rfq_id);

CREATE TABLE purchase_rfq_vendor_quotes (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    purchase_rfq_vendor_id UUID NOT NULL REFERENCES purchase_rfq_vendors(id) ON DELETE CASCADE,
    purchase_rfq_line_id UUID NOT NULL REFERENCES purchase_rfq_lines(id) ON DELETE CASCADE,
    quoted_unit_price NUMERIC(19, 4) NOT NULL CHECK (quoted_unit_price >= 0),
    quoted_line_total NUMERIC(19, 4) NOT NULL CHECK (quoted_line_total >= 0),
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_rfq_vendor_quotes_pair UNIQUE (purchase_rfq_vendor_id, purchase_rfq_line_id)
);
CREATE INDEX idx_rfq_vendor_quotes_vendor ON purchase_rfq_vendor_quotes (tenant_id, purchase_rfq_vendor_id);
CREATE INDEX idx_rfq_vendor_quotes_line ON purchase_rfq_vendor_quotes (tenant_id, purchase_rfq_line_id);

ALTER TABLE purchase_orders
    ADD COLUMN purchase_requisition_id UUID NULL REFERENCES purchase_requisitions(id) ON DELETE SET NULL,
    ADD COLUMN purchase_rfq_id UUID NULL REFERENCES purchase_rfqs(id) ON DELETE SET NULL;

CREATE INDEX idx_po_tenant_pr ON purchase_orders (tenant_id, purchase_requisition_id);
CREATE INDEX idx_po_tenant_rfq ON purchase_orders (tenant_id, purchase_rfq_id);

ALTER TABLE purchase_requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_requisitions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON purchase_requisitions
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE purchase_requisition_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_requisition_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON purchase_requisition_lines
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE purchase_rfqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_rfqs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON purchase_rfqs
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE purchase_rfq_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_rfq_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON purchase_rfq_lines
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE purchase_rfq_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_rfq_vendors FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON purchase_rfq_vendors
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE purchase_rfq_vendor_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_rfq_vendor_quotes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON purchase_rfq_vendor_quotes
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON
    purchase_requisitions,
    purchase_requisition_lines,
    purchase_rfqs,
    purchase_rfq_lines,
    purchase_rfq_vendors,
    purchase_rfq_vendor_quotes
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_po_tenant_rfq;
DROP INDEX IF EXISTS idx_po_tenant_pr;
ALTER TABLE purchase_orders
    DROP COLUMN IF EXISTS purchase_rfq_id,
    DROP COLUMN IF EXISTS purchase_requisition_id;

DROP TABLE IF EXISTS purchase_rfq_vendor_quotes CASCADE;
DROP TABLE IF EXISTS purchase_rfq_vendors CASCADE;
DROP TABLE IF EXISTS purchase_rfq_lines CASCADE;
DROP TABLE IF EXISTS purchase_rfqs CASCADE;
DROP TABLE IF EXISTS purchase_requisition_lines CASCADE;
DROP TABLE IF EXISTS purchase_requisitions CASCADE;
SQL);
    }
};
