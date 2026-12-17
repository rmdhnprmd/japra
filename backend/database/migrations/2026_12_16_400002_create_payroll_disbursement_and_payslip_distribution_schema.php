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
ALTER TABLE employees
    ADD COLUMN IF NOT EXISTS birth_date DATE NULL;

ALTER TABLE payroll_statutory_configs
    ADD COLUMN IF NOT EXISTS payslip_password_mode VARCHAR(20) NOT NULL DEFAULT 'NONE';

ALTER TABLE payroll_statutory_configs
    DROP CONSTRAINT IF EXISTS chk_psc_payslip_password_mode;
ALTER TABLE payroll_statutory_configs
    ADD CONSTRAINT chk_psc_payslip_password_mode
    CHECK (payslip_password_mode IN ('NONE', 'BIRTH_DATE', 'NIK'));

ALTER TABLE payout_batches
    ADD COLUMN IF NOT EXISTS channel VARCHAR(30) NOT NULL DEFAULT 'XENPAYOUTS',
    ADD COLUMN IF NOT EXISTS bank_export_format VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS exported_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS exported_by UUID NULL,
    ADD COLUMN IF NOT EXISTS manual_confirmed_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS manual_confirmed_by UUID NULL,
    ADD COLUMN IF NOT EXISTS manual_transfer_reference VARCHAR(120) NULL;

ALTER TABLE payout_batch_items
    ADD COLUMN IF NOT EXISTS channel VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS transfer_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS external_reference VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS failure_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS provider_status VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS provider_updated_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_webhook_event_id VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS reversal_journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL;

ALTER TABLE payout_batch_items
    DROP CONSTRAINT IF EXISTS chk_payout_batch_items_transfer_status;
ALTER TABLE payout_batch_items
    ADD CONSTRAINT chk_payout_batch_items_transfer_status
    CHECK (transfer_status IN ('PENDING', 'DISBURSED', 'FAILED'));

UPDATE payout_batch_items
SET
    transfer_status = CASE
        WHEN UPPER(status) = 'COMPLETED' THEN 'DISBURSED'
        WHEN UPPER(status) = 'FAILED' THEN 'FAILED'
        ELSE 'PENDING'
    END,
    external_reference = COALESCE(external_reference, xendit_disbursement_id),
    failure_reason = COALESCE(failure_reason, failure_code),
    channel = COALESCE(channel, 'XENPAYOUTS');

CREATE INDEX IF NOT EXISTS idx_payout_batch_items_external_ref
    ON payout_batch_items (external_reference)
    WHERE external_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS payslip_distributions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    payroll_batch_id UUID NOT NULL REFERENCES payroll_batches(id) ON DELETE CASCADE,
    payroll_batch_item_id UUID NOT NULL REFERENCES payroll_batch_items(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    channel VARCHAR(20) NOT NULL,
    recipient_masked VARCHAR(180) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    attempt_count INTEGER NOT NULL DEFAULT 0,
    idempotency_key VARCHAR(120) NOT NULL,
    provider_message_id VARCHAR(120) NULL,
    failure_reason TEXT NULL,
    password_mode VARCHAR(20) NOT NULL DEFAULT 'NONE',
    dispatched_by UUID NULL,
    sent_at TIMESTAMPTZ NULL,
    last_attempt_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payslip_distributions_item_channel UNIQUE (tenant_id, payroll_batch_item_id, channel),
    CONSTRAINT chk_payslip_distributions_channel CHECK (channel IN ('EMAIL', 'WHATSAPP')),
    CONSTRAINT chk_payslip_distributions_status CHECK (status IN ('PENDING', 'SENT', 'FAILED'))
);

CREATE INDEX IF NOT EXISTS idx_payslip_distributions_batch
    ON payslip_distributions (tenant_id, payroll_batch_id, status);

ALTER TABLE payslip_distributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payslip_distributions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON payslip_distributions;
CREATE POLICY tenant_isolation_policy ON payslip_distributions
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

REVOKE ALL ON payslip_distributions FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON payslip_distributions TO app_runtime, app_super_admin;
GRANT SELECT ON payslip_distributions TO japra_owner;
GRANT SELECT, DELETE ON payslip_distributions TO app_compliance_worker;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP POLICY IF EXISTS tenant_isolation_policy ON payslip_distributions;
DROP TABLE IF EXISTS payslip_distributions CASCADE;

DROP INDEX IF EXISTS idx_payout_batch_items_external_ref;

ALTER TABLE payout_batch_items
    DROP CONSTRAINT IF EXISTS chk_payout_batch_items_transfer_status,
    DROP COLUMN IF EXISTS reversal_journal_entry_id,
    DROP COLUMN IF EXISTS last_webhook_event_id,
    DROP COLUMN IF EXISTS provider_updated_at,
    DROP COLUMN IF EXISTS provider_status,
    DROP COLUMN IF EXISTS failure_reason,
    DROP COLUMN IF EXISTS external_reference,
    DROP COLUMN IF EXISTS transfer_status,
    DROP COLUMN IF EXISTS channel;

ALTER TABLE payout_batches
    DROP COLUMN IF EXISTS manual_transfer_reference,
    DROP COLUMN IF EXISTS manual_confirmed_by,
    DROP COLUMN IF EXISTS manual_confirmed_at,
    DROP COLUMN IF EXISTS exported_by,
    DROP COLUMN IF EXISTS exported_at,
    DROP COLUMN IF EXISTS bank_export_format,
    DROP COLUMN IF EXISTS channel;

ALTER TABLE payroll_statutory_configs
    DROP CONSTRAINT IF EXISTS chk_psc_payslip_password_mode,
    DROP COLUMN IF EXISTS payslip_password_mode;

ALTER TABLE employees
    DROP COLUMN IF EXISTS birth_date;
SQL);
    }
};
