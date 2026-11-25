<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP Sprint 4 migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
-- 1. Extend employees table with HR profile, PTKP, encrypted tax vault pointer, & leave quota
ALTER TABLE employees
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS employment_type VARCHAR(30) NOT NULL DEFAULT 'PERMANENT',
    ADD COLUMN IF NOT EXISTS position_title VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS department VARCHAR(80) NULL,
    ADD COLUMN IF NOT EXISTS ptkp_status VARCHAR(10) NOT NULL DEFAULT 'TK/0',
    ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS tax_id_vault_ref UUID NULL,
    ADD COLUMN IF NOT EXISTS nik_masked VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS npwp_masked VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS joined_at DATE NULL,
    ADD COLUMN IF NOT EXISTS annual_leave_quota SMALLINT NOT NULL DEFAULT 12,
    ADD COLUMN IF NOT EXISTS annual_leave_used SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE employees DROP CONSTRAINT IF EXISTS employees_employment_type_check;
ALTER TABLE employees ADD CONSTRAINT employees_employment_type_check
    CHECK (employment_type IN ('PERMANENT', 'CONTRACT', 'PROBATION', 'PART_TIME'));

ALTER TABLE employees DROP CONSTRAINT IF EXISTS employees_ptkp_status_check;
ALTER TABLE employees ADD CONSTRAINT employees_ptkp_status_check
    CHECK (ptkp_status IN ('TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3', 'K/I/0', 'K/I/1', 'K/I/2', 'K/I/3'));

ALTER TABLE employees DROP CONSTRAINT IF EXISTS employees_status_check;
ALTER TABLE employees ADD CONSTRAINT employees_status_check
    CHECK (status IN ('ACTIVE', 'ON_LEAVE', 'TERMINATED'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_employees_tenant_user
    ON employees (tenant_id, user_id)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_employees_tenant_branch_status
    ON employees (tenant_id, branch_id, status);

-- 2. Operational HR Tables: work_shifts, attendances, leave_requests
CREATE TABLE work_shifts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    shift_date DATE NOT NULL,
    shift_name VARCHAR(60) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_work_shifts_emp_date UNIQUE (tenant_id, employee_id, shift_date, shift_name)
);
CREATE INDEX idx_work_shifts_branch_date ON work_shifts (tenant_id, branch_id, shift_date);

CREATE TABLE attendances (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PRESENT'
        CHECK (status IN ('PRESENT', 'LATE', 'ABSENT', 'LEAVE', 'SICK', 'HALF_DAY')),
    clock_in_at TIMESTAMPTZ NULL,
    clock_out_at TIMESTAMPTZ NULL,
    overtime_hours NUMERIC(6, 2) NOT NULL DEFAULT 0.00 CHECK (overtime_hours >= 0),
    source VARCHAR(30) NOT NULL DEFAULT 'MANUAL'
        CHECK (source IN ('MANUAL', 'CSV_IMPORT', 'TIMESHEET')),
    notes TEXT NULL,
    recorded_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_attendances_emp_date UNIQUE (tenant_id, employee_id, attendance_date)
);
CREATE INDEX idx_attendances_branch_date ON attendances (tenant_id, branch_id, attendance_date DESC);

CREATE TABLE leave_requests (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    leave_type VARCHAR(30) NOT NULL DEFAULT 'ANNUAL'
        CHECK (leave_type IN ('ANNUAL', 'SICK', 'UNPAID', 'MATERNITY', 'EMERGENCY')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    total_days SMALLINT NOT NULL CHECK (total_days > 0),
    reason TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    requested_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    decided_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ NULL,
    decision_notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_leave_requests_branch_status ON leave_requests (tenant_id, branch_id, status, start_date DESC);

-- 3. Payroll Batches enhancements & Tech 10 payroll_batch_items
ALTER TABLE payroll_batches
    ADD COLUMN IF NOT EXISTS run_group_id UUID NULL,
    ADD COLUMN IF NOT EXISTS batch_number VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS total_gross_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS total_pph21_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS total_bpjs_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS total_bpjs_employer NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS total_shortage_deduction NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS total_net_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS disbursed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS disbursed_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS cash_bank_account_id UUID NULL REFERENCES cash_bank_accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS disbursement_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reversal_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS approval_item_id UUID NULL REFERENCES approval_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS auditor_decision_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS idempotency_key UUID NULL,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE payroll_batches DROP CONSTRAINT IF EXISTS payroll_batches_status_check;
ALTER TABLE payroll_batches ADD CONSTRAINT payroll_batches_status_check
    CHECK (status IN (
        'DRAFT',
        'SUBMITTED',
        'VERIFIED',
        'PENDING_APPROVAL',
        'AWAITING_AUDITOR_SIGN_OFF',
        'APPROVED_FOR_DISBURSEMENT',
        'REJECTED_BY_AUDITOR',
        'REJECTED',
        'DISBURSED',
        'PARTIALLY_FAILED_DISBURSEMENT'
    ));

CREATE UNIQUE INDEX IF NOT EXISTS uq_payroll_batches_number
    ON payroll_batches (tenant_id, batch_number)
    WHERE batch_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payroll_batches_idempotency
    ON payroll_batches (tenant_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payroll_batches_branch_period
    ON payroll_batches (tenant_id, branch_id, period_year_month DESC, batch_scope);

CREATE TABLE payroll_batch_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    payroll_batch_id UUID NOT NULL REFERENCES payroll_batches(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    base_salary NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    allowances_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    overtime_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    pph21_mode VARCHAR(20) NOT NULL DEFAULT 'NET' CHECK (pph21_mode IN ('NET', 'GROSS_UP')),
    pph21_gross_up_allowance NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    gross_salary NUMERIC(19, 4) NOT NULL,
    pph21_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_kes_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_jht_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_jp_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_kes_employer NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_jkk_employer NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_jkm_employer NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_jht_employer NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_jp_employer NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_employer_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    shortage_claim_deduction NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    shortage_claim_carry_forward NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    shortage_claim_id UUID NULL REFERENCES employee_shortage_claims(id) ON DELETE SET NULL,
    net_take_home_pay NUMERIC(19, 4) NOT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payroll_batch_employee UNIQUE (tenant_id, payroll_batch_id, employee_id),
    CONSTRAINT chk_pp36_deduction_cap CHECK (shortage_claim_deduction <= gross_salary * 0.5000)
);
CREATE INDEX idx_payroll_batch_items_batch ON payroll_batch_items (tenant_id, payroll_batch_id);

-- 4. Payout batches & payout items supporting columns
ALTER TABLE payout_batches
    ADD COLUMN IF NOT EXISTS cash_bank_account_id UUID NULL REFERENCES cash_bank_accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS idempotency_key UUID NULL,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE payout_batch_items
    ADD COLUMN IF NOT EXISTS payroll_batch_item_id UUID NULL REFERENCES payroll_batch_items(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS idempotency_key UUID NULL,
    ADD COLUMN IF NOT EXISTS retry_count SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS disbursed_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS is_sample_data BOOLEAN NOT NULL DEFAULT FALSE;
SQL);

        $newTenantTables = [
            'work_shifts',
            'attendances',
            'leave_requests',
            'payroll_batch_items',
        ];

        foreach ($newTenantTables as $table) {
            DB::unprepared(<<<SQL
ALTER TABLE {$table} ENABLE ROW LEVEL SECURITY;
ALTER TABLE {$table} FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON {$table};
CREATE POLICY tenant_isolation_policy ON {$table}
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON {$table} TO app_runtime, app_super_admin;
GRANT SELECT, DELETE ON {$table} TO app_compliance_worker;
SQL);
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE payout_batch_items
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS disbursed_at,
    DROP COLUMN IF EXISTS retry_count,
    DROP COLUMN IF EXISTS idempotency_key,
    DROP COLUMN IF EXISTS payroll_batch_item_id;

ALTER TABLE payout_batches
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS idempotency_key,
    DROP COLUMN IF EXISTS cash_bank_account_id;

DROP TABLE IF EXISTS payroll_batch_items CASCADE;

DROP INDEX IF EXISTS idx_payroll_batches_branch_period;
DROP INDEX IF EXISTS uq_payroll_batches_idempotency;
DROP INDEX IF EXISTS uq_payroll_batches_number;

ALTER TABLE payroll_batches
    DROP COLUMN IF EXISTS is_sample_data,
    DROP COLUMN IF EXISTS idempotency_key,
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS auditor_decision_reason,
    DROP COLUMN IF EXISTS approval_item_id,
    DROP COLUMN IF EXISTS reversal_journal_entry_id,
    DROP COLUMN IF EXISTS disbursement_journal_entry_id,
    DROP COLUMN IF EXISTS cash_bank_account_id,
    DROP COLUMN IF EXISTS disbursed_at,
    DROP COLUMN IF EXISTS disbursed_by,
    DROP COLUMN IF EXISTS approved_at,
    DROP COLUMN IF EXISTS verified_at,
    DROP COLUMN IF EXISTS verified_by,
    DROP COLUMN IF EXISTS total_net_amount,
    DROP COLUMN IF EXISTS total_shortage_deduction,
    DROP COLUMN IF EXISTS total_bpjs_employer,
    DROP COLUMN IF EXISTS total_bpjs_employee,
    DROP COLUMN IF EXISTS total_pph21_amount,
    DROP COLUMN IF EXISTS total_gross_amount,
    DROP COLUMN IF EXISTS batch_number,
    DROP COLUMN IF EXISTS run_group_id;

DROP TABLE IF EXISTS leave_requests CASCADE;
DROP TABLE IF EXISTS attendances CASCADE;
DROP TABLE IF EXISTS work_shifts CASCADE;

DROP INDEX IF EXISTS idx_employees_tenant_branch_status;
DROP INDEX IF EXISTS uq_employees_tenant_user;

ALTER TABLE employees
    DROP COLUMN IF EXISTS status,
    DROP COLUMN IF EXISTS annual_leave_used,
    DROP COLUMN IF EXISTS annual_leave_quota,
    DROP COLUMN IF EXISTS joined_at,
    DROP COLUMN IF EXISTS npwp_masked,
    DROP COLUMN IF EXISTS nik_masked,
    DROP COLUMN IF EXISTS tax_id_vault_ref,
    DROP COLUMN IF EXISTS bank_account_holder,
    DROP COLUMN IF EXISTS ptkp_status,
    DROP COLUMN IF EXISTS department,
    DROP COLUMN IF EXISTS position_title,
    DROP COLUMN IF EXISTS employment_type,
    DROP COLUMN IF EXISTS phone_number;
SQL);
    }
};
