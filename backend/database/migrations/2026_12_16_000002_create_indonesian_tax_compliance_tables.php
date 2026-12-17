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
CREATE TABLE tax_periods (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    period_ym VARCHAR(7) NOT NULL,
    tax_type VARCHAR(30) NOT NULL CHECK (tax_type IN ('PPN_1111', 'PPH_UNIFIKASI', 'PPH_25', 'PPH_BADAN')),
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'CALCULATED', 'SUBMITTED', 'AMENDED')),
    vat_output_dpp NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    vat_output_tax NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    vat_input_creditable_dpp NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    vat_input_creditable_tax NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    vat_input_non_creditable_tax NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    prior_period_compensation NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    net_vat_payable NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    carry_forward_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpe_number VARCHAR(80) NULL,
    ntpn_number VARCHAR(80) NULL,
    submitted_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ NULL,
    notes TEXT NULL,
    metadata_json JSONB NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_tax_periods_tenant_branch_ym_type
    ON tax_periods (tenant_id, COALESCE(branch_id, '00000000-0000-0000-0000-000000000000'::uuid), period_ym, tax_type);

CREATE INDEX idx_tax_periods_tenant_ym
    ON tax_periods (tenant_id, period_ym DESC);

ALTER TABLE tax_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_periods FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON tax_periods
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON tax_periods
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

CREATE TABLE tax_mappings (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    tax_category VARCHAR(20) NOT NULL CHECK (tax_category IN ('PPN', 'PPH_23', 'PPH_4_2', 'PPH_22', 'PPH_21')),
    tax_object_code VARCHAR(40) NOT NULL,
    rate_npwp NUMERIC(8, 4) NOT NULL DEFAULT 0.0000,
    rate_non_npwp NUMERIC(8, 4) NOT NULL DEFAULT 0.0000,
    coa_payable_id UUID NULL REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    coa_prepaid_id UUID NULL REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_tax_mappings_tenant_code
    ON tax_mappings (tenant_id, code);

ALTER TABLE tax_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_mappings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON tax_mappings
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON tax_mappings
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

CREATE TABLE withholding_tax_certificates (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    period_ym VARCHAR(7) NOT NULL,
    direction VARCHAR(16) NOT NULL CHECK (direction IN ('PAYABLE', 'PREPAID')),
    tax_category VARCHAR(20) NOT NULL CHECK (tax_category IN ('PPH_23', 'PPH_4_2', 'PPH_22')),
    tax_mapping_id UUID NULL REFERENCES tax_mappings(id) ON DELETE SET NULL,
    tax_object_code VARCHAR(40) NOT NULL,
    certificate_number VARCHAR(80) NOT NULL,
    certificate_date DATE NOT NULL,
    counterparty_type VARCHAR(20) NOT NULL CHECK (counterparty_type IN ('SUPPLIER', 'CUSTOMER', 'OTHER')),
    counterparty_id UUID NULL,
    counterparty_name VARCHAR(160) NOT NULL,
    counterparty_npwp VARCHAR(40) NULL,
    source_type VARCHAR(30) NOT NULL DEFAULT 'MANUAL',
    source_id UUID NULL,
    dpp_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_rate NUMERIC(8, 4) NOT NULL DEFAULT 0.0000,
    tax_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ISSUED', 'REPORTED', 'VOID')),
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_wtc_tenant_period_category
    ON withholding_tax_certificates (tenant_id, period_ym, tax_category);

ALTER TABLE withholding_tax_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE withholding_tax_certificates FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON withholding_tax_certificates
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON withholding_tax_certificates
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

CREATE TABLE fiscal_reconciliation_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    fiscal_year SMALLINT NOT NULL CHECK (fiscal_year BETWEEN 2000 AND 2100),
    coa_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE CASCADE,
    adjustment_type VARCHAR(30) NOT NULL CHECK (adjustment_type IN ('POSITIVE_PERMANENT', 'POSITIVE_TEMPORARY', 'NEGATIVE_PERMANENT', 'NEGATIVE_TEMPORARY')),
    amount NUMERIC(19, 4) NOT NULL,
    tax_basis_reference VARCHAR(120) NULL,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_fri_tenant_year
    ON fiscal_reconciliation_items (tenant_id, fiscal_year DESC);

ALTER TABLE fiscal_reconciliation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE fiscal_reconciliation_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON fiscal_reconciliation_items
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON fiscal_reconciliation_items
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

ALTER TABLE supplier_bills
    ADD COLUMN IF NOT EXISTS is_vat_creditable BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS tax_invoice_no VARCHAR(100) NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE supplier_bills
    DROP COLUMN IF EXISTS is_vat_creditable;

DROP TABLE IF EXISTS fiscal_reconciliation_items CASCADE;
DROP TABLE IF EXISTS withholding_tax_certificates CASCADE;
DROP TABLE IF EXISTS tax_mappings CASCADE;
DROP TABLE IF EXISTS tax_periods CASCADE;
SQL);
    }
};
