<?php

declare(strict_types=1);

use App\Services\Hr\Pph21TerCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
-- 1. Tenant-level BPJS & Payroll Statutory Configs (L2-HR-02)
CREATE TABLE payroll_statutory_configs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    bpjs_kes_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    bpjs_tk_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    bpjs_kes_cap NUMERIC(19, 4) NOT NULL DEFAULT 12000000.0000 CHECK (bpjs_kes_cap >= 0),
    bpjs_jp_cap NUMERIC(19, 4) NOT NULL DEFAULT 10547400.0000 CHECK (bpjs_jp_cap >= 0),
    jkk_risk_class VARCHAR(20) NOT NULL DEFAULT 'CLASS_1'
        CHECK (jkk_risk_class IN ('CLASS_1', 'CLASS_2', 'CLASS_3', 'CLASS_4', 'CLASS_5')),
    jkk_rate NUMERIC(8, 6) NOT NULL DEFAULT 0.002400 CHECK (jkk_rate >= 0 AND jkk_rate <= 0.100000),
    bpjs_kes_employee_rate NUMERIC(8, 6) NOT NULL DEFAULT 0.010000 CHECK (bpjs_kes_employee_rate >= 0 AND bpjs_kes_employee_rate <= 0.5),
    bpjs_kes_employer_rate NUMERIC(8, 6) NOT NULL DEFAULT 0.040000 CHECK (bpjs_kes_employer_rate >= 0 AND bpjs_kes_employer_rate <= 0.5),
    bpjs_jht_employee_rate NUMERIC(8, 6) NOT NULL DEFAULT 0.020000 CHECK (bpjs_jht_employee_rate >= 0 AND bpjs_jht_employee_rate <= 0.5),
    bpjs_jht_employer_rate NUMERIC(8, 6) NOT NULL DEFAULT 0.037000 CHECK (bpjs_jht_employer_rate >= 0 AND bpjs_jht_employer_rate <= 0.5),
    bpjs_jp_employee_rate NUMERIC(8, 6) NOT NULL DEFAULT 0.010000 CHECK (bpjs_jp_employee_rate >= 0 AND bpjs_jp_employee_rate <= 0.5),
    bpjs_jp_employer_rate NUMERIC(8, 6) NOT NULL DEFAULT 0.020000 CHECK (bpjs_jp_employer_rate >= 0 AND bpjs_jp_employer_rate <= 0.5),
    bpjs_jkm_employer_rate NUMERIC(8, 6) NOT NULL DEFAULT 0.003000 CHECK (bpjs_jkm_employer_rate >= 0 AND bpjs_jkm_employer_rate <= 0.5),
    default_pph21_method VARCHAR(20) NOT NULL DEFAULT 'GROSS'
        CHECK (default_pph21_method IN ('GROSS', 'NETT', 'GROSS_UP')),
    company_npwp VARCHAR(40) NULL,
    tax_signer_name VARCHAR(150) NULL,
    tax_signer_npwp VARCHAR(40) NULL,
    updated_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payroll_statutory_configs_tenant UNIQUE (tenant_id)
);

ALTER TABLE payroll_statutory_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_statutory_configs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON payroll_statutory_configs;
CREATE POLICY tenant_isolation_policy ON payroll_statutory_configs
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

REVOKE ALL PRIVILEGES ON TABLE payroll_statutory_configs
    FROM PUBLIC, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;

GRANT SELECT, INSERT, UPDATE, DELETE ON payroll_statutory_configs
    TO app_runtime, app_super_admin, japra_owner;
GRANT SELECT, DELETE ON payroll_statutory_configs
    TO app_compliance_worker;

-- 2. Official DJP PMK 168/2023 TER Reference Brackets (L2-HR-01)
CREATE TABLE tax_ter_brackets (
    id UUID PRIMARY KEY,
    ter_category CHAR(1) NOT NULL CHECK (ter_category IN ('A', 'B', 'C')),
    bracket_order SMALLINT NOT NULL CHECK (bracket_order > 0),
    min_gross NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    max_gross NUMERIC(19, 4) NULL,
    rate_percent NUMERIC(6, 4) NOT NULL CHECK (rate_percent >= 0 AND rate_percent <= 100),
    regulation_ref VARCHAR(40) NOT NULL DEFAULT 'PP-58/2023-PMK-168/2023',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tax_ter_category_order UNIQUE (ter_category, bracket_order)
);

CREATE INDEX idx_tax_ter_lookup ON tax_ter_brackets (ter_category, bracket_order, max_gross);

REVOKE ALL PRIVILEGES ON TABLE tax_ter_brackets
    FROM PUBLIC, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;

GRANT SELECT ON tax_ter_brackets
    TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

-- 3. Extend employees with fixed allowance (THR/BPJS basis), BPJS card numbers, and resign date
ALTER TABLE employees
    ADD COLUMN IF NOT EXISTS fixed_allowance_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (fixed_allowance_amount >= 0),
    ADD COLUMN IF NOT EXISTS bpjs_kes_number VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS bpjs_tk_number VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS resigned_at DATE NULL;

-- 4. Extend payroll_batches for THR runs & December Pasal 17 reconciliation (L2-HR-01, L2-HR-05)
ALTER TABLE payroll_batches
    ADD COLUMN IF NOT EXISTS run_type VARCHAR(20) NOT NULL DEFAULT 'MONTHLY'
        CHECK (run_type IN ('MONTHLY', 'THR')),
    ADD COLUMN IF NOT EXISTS thr_holiday_date DATE NULL,
    ADD COLUMN IF NOT EXISTS is_year_end_reconciliation BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS total_thr_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000;

CREATE INDEX IF NOT EXISTS idx_payroll_batches_run_type_period
    ON payroll_batches (tenant_id, period_year_month, run_type);

-- 5. Extend payroll_batch_items with auditable PPh 21 TER / Pasal 17 & THR breakdown (L2-HR-01, L2-HR-05)
ALTER TABLE payroll_batch_items
    ADD COLUMN IF NOT EXISTS thr_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS bonus_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS pph21_employer_borne NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS pph21_ter_category CHAR(1) NULL CHECK (pph21_ter_category IS NULL OR pph21_ter_category IN ('A', 'B', 'C')),
    ADD COLUMN IF NOT EXISTS pph21_ter_rate_percent NUMERIC(6, 4) NULL,
    ADD COLUMN IF NOT EXISTS pph21_taxable_gross NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS pph21_annual_reconciliation_adjustment NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS pph21_calculation_method VARCHAR(30) NOT NULL DEFAULT 'TER_MONTHLY'
        CHECK (pph21_calculation_method IN ('TER_MONTHLY', 'PASAL_17_ANNUAL', 'MANUAL_OVERRIDE')),
    ADD COLUMN IF NOT EXISTS pph21_breakdown_json JSONB NULL;

ALTER TABLE payroll_batch_items DROP CONSTRAINT IF EXISTS payroll_batch_items_pph21_mode_check;
ALTER TABLE payroll_batch_items ADD CONSTRAINT payroll_batch_items_pph21_mode_check
    CHECK (pph21_mode IN ('GROSS', 'NET', 'NETT', 'GROSS_UP'));
SQL);

        // Seed official PMK 168/2023 TER A/B/C reference brackets
        $now = now()->toIso8601String();
        $rows = array_map(static fn (array $row): array => [
            'id' => Uuid::v7()->toRfc4122(),
            'ter_category' => $row['ter_category'],
            'bracket_order' => $row['bracket_order'],
            'min_gross' => number_format($row['min_gross'], 4, '.', ''),
            'max_gross' => $row['max_gross'] !== null ? number_format($row['max_gross'], 4, '.', '') : null,
            'rate_percent' => number_format($row['rate_percent'], 4, '.', ''),
            'regulation_ref' => $row['regulation_ref'],
            'created_at' => $now,
        ], Pph21TerCatalog::flattenedBrackets());

        DB::table('tax_ter_brackets')->insert($rows);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE payroll_batch_items DROP CONSTRAINT IF EXISTS payroll_batch_items_pph21_mode_check;
ALTER TABLE payroll_batch_items ADD CONSTRAINT payroll_batch_items_pph21_mode_check
    CHECK (pph21_mode IN ('NET', 'GROSS_UP'));

ALTER TABLE payroll_batch_items
    DROP COLUMN IF EXISTS pph21_breakdown_json,
    DROP COLUMN IF EXISTS pph21_calculation_method,
    DROP COLUMN IF EXISTS pph21_annual_reconciliation_adjustment,
    DROP COLUMN IF EXISTS pph21_taxable_gross,
    DROP COLUMN IF EXISTS pph21_ter_rate_percent,
    DROP COLUMN IF EXISTS pph21_ter_category,
    DROP COLUMN IF EXISTS pph21_employer_borne,
    DROP COLUMN IF EXISTS bonus_amount,
    DROP COLUMN IF EXISTS thr_amount;

DROP INDEX IF EXISTS idx_payroll_batches_run_type_period;

ALTER TABLE payroll_batches
    DROP COLUMN IF EXISTS total_thr_amount,
    DROP COLUMN IF EXISTS is_year_end_reconciliation,
    DROP COLUMN IF EXISTS thr_holiday_date,
    DROP COLUMN IF EXISTS run_type;

ALTER TABLE employees
    DROP COLUMN IF EXISTS resigned_at,
    DROP COLUMN IF EXISTS bpjs_tk_number,
    DROP COLUMN IF EXISTS bpjs_kes_number,
    DROP COLUMN IF EXISTS fixed_allowance_amount;

DROP TABLE IF EXISTS tax_ter_brackets CASCADE;
DROP TABLE IF EXISTS payroll_statutory_configs CASCADE;
SQL);
    }
};
