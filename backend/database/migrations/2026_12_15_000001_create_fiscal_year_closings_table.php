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
CREATE TABLE fiscal_year_closings (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    fiscal_year SMALLINT NOT NULL CHECK (fiscal_year BETWEEN 2000 AND 2100),
    closing_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'CLOSED' CHECK (status IN ('CLOSED', 'REVERSED')),
    retained_earnings_coa_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    closing_journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE RESTRICT,
    reversal_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE RESTRICT,
    total_revenue NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_cogs NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_expenses NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    net_income NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    closed_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    closed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reversed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    reversed_at TIMESTAMPTZ NULL,
    reversal_reason TEXT NULL,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_fiscal_year_closings_active
    ON fiscal_year_closings (tenant_id, branch_id, fiscal_year)
    WHERE status = 'CLOSED';

CREATE INDEX idx_fiscal_year_closings_branch_year
    ON fiscal_year_closings (tenant_id, branch_id, fiscal_year DESC);

ALTER TABLE fiscal_year_closings ENABLE ROW LEVEL SECURITY;
ALTER TABLE fiscal_year_closings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON fiscal_year_closings
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON fiscal_year_closings
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS fiscal_year_closings CASCADE;
SQL);
    }
};
