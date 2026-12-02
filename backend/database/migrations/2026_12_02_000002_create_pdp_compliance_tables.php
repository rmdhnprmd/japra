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
-- 1. UU PDP Data Subject Requests (Export & Right-to-Erasure / Pseudonymization)
CREATE TABLE pdp_data_subject_requests (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    request_type VARCHAR(20) NOT NULL CHECK (request_type IN ('EXPORT', 'ERASURE')),
    subject_type VARCHAR(20) NOT NULL CHECK (subject_type IN ('USER', 'EMPLOYEE', 'CUSTOMER', 'SUPPLIER')),
    subject_id UUID NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED')),
    pseudonym_id CHAR(64) NULL,
    redacted_label VARCHAR(80) NULL,
    legal_override_applied BOOLEAN NOT NULL DEFAULT FALSE,
    legal_basis_note TEXT NULL,
    result_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    requested_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    processed_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_pdp_dsr_tenant_created ON pdp_data_subject_requests (tenant_id, created_at DESC);
CREATE INDEX idx_pdp_dsr_tenant_subject ON pdp_data_subject_requests (tenant_id, subject_type, subject_id);

-- 2. Tenant Record of Processing Activities (RoPA — UU PDP / GATE-1 B4)
CREATE TABLE tenant_ropa_records (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    activity_code VARCHAR(60) NOT NULL,
    activity_name VARCHAR(150) NOT NULL,
    purpose TEXT NOT NULL,
    legal_basis VARCHAR(80) NOT NULL,
    processing_classification VARCHAR(40) NOT NULL DEFAULT 'PSEUDONYMIZATION'
        CHECK (processing_classification IN ('PSEUDONYMIZATION', 'ENCRYPTION', 'ANONYMIZATION')),
    data_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
    retention_policy VARCHAR(120) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tenant_ropa_code UNIQUE (tenant_id, activity_code)
);
CREATE INDEX idx_tenant_ropa_tenant_active ON tenant_ropa_records (tenant_id, is_active);

-- 3. FORCE ROW LEVEL SECURITY & tenant_isolation_policy
ALTER TABLE pdp_data_subject_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE pdp_data_subject_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON pdp_data_subject_requests
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE tenant_ropa_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_ropa_records FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON tenant_ropa_records
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 4. Least-privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON pdp_data_subject_requests, tenant_ropa_records TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON pdp_data_subject_requests, tenant_ropa_records, tax_compliance_vault TO app_compliance_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON pdp_data_subject_requests, tenant_ropa_records TO app_super_admin;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS tenant_ropa_records CASCADE;
DROP TABLE IF EXISTS pdp_data_subject_requests CASCADE;
SQL);
    }
};
