<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP Sprint 2B migration requires PostgreSQL 16+.');
        }

        DB::unprepared(<<<'SQL'
-- 1. Auditor Email verification, 72-hour protected rotation, & Light single-owner override toggle (PRD 06 §6.9 & PRD 16 §2.2)
ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS auditor_verification_code_hash VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS auditor_verification_expires_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS auditor_email_verified_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS auditor_pending_email VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS auditor_rotation_effective_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS auditor_rotation_cancel_token_hash VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS single_owner_override_enabled BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Approval Inbox enrichment: vertical audit timeline, bulk-approve 5-criteria flags, & payroll sub-batch isolation (PRD 03 §6.3 & PRD 16 §4.1)
ALTER TABLE approval_items
    ADD COLUMN IF NOT EXISTS subject_reference VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS subject_summary TEXT NULL,
    ADD COLUMN IF NOT EXISTS has_anomaly_flag BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS requires_single_owner_override BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_payroll_final BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS payroll_sub_batch VARCHAR(30) NULL
        CHECK (payroll_sub_batch IS NULL OR payroll_sub_batch IN ('REGULAR', 'EXECUTIVE', 'OWNER')),
    ADD COLUMN IF NOT EXISTS is_period_reopen BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS timeline JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 3. Performance indexes for Approval Inbox (Primary read) & Activity Log keyset pagination / streaming export
CREATE INDEX IF NOT EXISTS idx_approval_items_inbox
    ON approval_items (tenant_id, status, tier_level, branch_id, sla_due_at);

CREATE INDEX IF NOT EXISTS idx_approval_items_maker
    ON approval_items (tenant_id, maker_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_keyset
    ON activity_logs (tenant_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_event_rule
    ON activity_logs (tenant_id, event_type, rule_code);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_activity_logs_event_rule;
DROP INDEX IF EXISTS idx_activity_logs_keyset;
DROP INDEX IF EXISTS idx_approval_items_maker;
DROP INDEX IF EXISTS idx_approval_items_inbox;

ALTER TABLE approval_items
    DROP COLUMN IF EXISTS timeline,
    DROP COLUMN IF EXISTS is_period_reopen,
    DROP COLUMN IF EXISTS payroll_sub_batch,
    DROP COLUMN IF EXISTS is_payroll_final,
    DROP COLUMN IF EXISTS requires_single_owner_override,
    DROP COLUMN IF EXISTS has_anomaly_flag,
    DROP COLUMN IF EXISTS subject_summary,
    DROP COLUMN IF EXISTS subject_reference;

ALTER TABLE tenants
    DROP COLUMN IF EXISTS single_owner_override_enabled,
    DROP COLUMN IF EXISTS auditor_rotation_cancel_token_hash,
    DROP COLUMN IF EXISTS auditor_rotation_effective_at,
    DROP COLUMN IF EXISTS auditor_pending_email,
    DROP COLUMN IF EXISTS auditor_email_verified_at,
    DROP COLUMN IF EXISTS auditor_verification_expires_at,
    DROP COLUMN IF EXISTS auditor_verification_code_hash;
SQL);
    }
};

