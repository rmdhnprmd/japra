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
CREATE TABLE ap_payments (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    purchase_order_id UUID NULL REFERENCES purchase_orders(id) ON DELETE SET NULL,
    payment_number VARCHAR(60) NOT NULL,
    payment_type VARCHAR(30) NOT NULL DEFAULT 'BILL_PAYMENT'
        CHECK (payment_type IN ('BILL_PAYMENT', 'MULTI_BILL', 'SUPPLIER_DEPOSIT')),
    cash_bank_account_id UUID NOT NULL REFERENCES cash_bank_accounts(id) ON DELETE RESTRICT,
    payment_date DATE NOT NULL,
    transfer_reference VARCHAR(120) NOT NULL,
    payment_proof_attachment_key VARCHAR(255) NULL,
    paid_amount NUMERIC(19, 4) NOT NULL CHECK (paid_amount > 0),
    allocated_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (allocated_amount >= 0),
    unallocated_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (unallocated_amount >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED')),
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    paid_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    paid_at TIMESTAMPTZ NULL,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_ap_payments_tenant_number UNIQUE (tenant_id, payment_number)
);
CREATE INDEX idx_ap_payments_branch_created ON ap_payments (tenant_id, branch_id, created_at DESC);
CREATE INDEX idx_ap_payments_supplier ON ap_payments (tenant_id, supplier_id, created_at DESC);
CREATE INDEX idx_ap_payments_po ON ap_payments (tenant_id, purchase_order_id);

CREATE TABLE ap_payment_allocations (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    ap_payment_id UUID NOT NULL REFERENCES ap_payments(id) ON DELETE CASCADE,
    supplier_bill_id UUID NOT NULL REFERENCES supplier_bills(id) ON DELETE RESTRICT,
    allocated_amount NUMERIC(19, 4) NOT NULL CHECK (allocated_amount > 0),
    allocated_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    allocated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_ap_payment_allocations_pair UNIQUE (ap_payment_id, supplier_bill_id)
);
CREATE INDEX idx_ap_payment_allocations_payment ON ap_payment_allocations (tenant_id, ap_payment_id);
CREATE INDEX idx_ap_payment_allocations_bill ON ap_payment_allocations (tenant_id, supplier_bill_id);

CREATE TABLE ap_credit_applications (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    supplier_bill_id UUID NOT NULL REFERENCES supplier_bills(id) ON DELETE RESTRICT,
    application_number VARCHAR(60) NOT NULL,
    source_type VARCHAR(30) NOT NULL CHECK (source_type IN ('AP_PAYMENT', 'DEBIT_NOTE')),
    source_id UUID NOT NULL,
    applied_amount NUMERIC(19, 4) NOT NULL CHECK (applied_amount > 0),
    application_date DATE NOT NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    applied_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_ap_credit_applications_supplier ON ap_credit_applications (tenant_id, supplier_id, applied_at DESC);
CREATE INDEX idx_ap_credit_applications_bill ON ap_credit_applications (tenant_id, supplier_bill_id);
CREATE INDEX idx_ap_credit_applications_source ON ap_credit_applications (tenant_id, source_type, source_id);

ALTER TABLE ap_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ap_payments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON ap_payments
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE ap_payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ap_payment_allocations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON ap_payment_allocations
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE ap_credit_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE ap_credit_applications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON ap_credit_applications
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON ap_payments, ap_payment_allocations, ap_credit_applications
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS ap_credit_applications CASCADE;
DROP TABLE IF EXISTS ap_payment_allocations CASCADE;
DROP TABLE IF EXISTS ap_payments CASCADE;
SQL);
    }
};
