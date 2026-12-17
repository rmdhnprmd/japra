<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP SLA escalation migration requires PostgreSQL 16+.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE approval_items
    ADD COLUMN IF NOT EXISTS sla_warning_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS sla_breach_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS sla_warning_sent_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS sla_breached_at TIMESTAMPTZ NULL;

UPDATE approval_items
SET
    sla_breach_at = COALESCE(sla_breach_at, sla_due_at),
    sla_warning_at = COALESCE(
        sla_warning_at,
        LEAST(
            COALESCE(first_submitted_at, created_at) + ((sla_due_at - COALESCE(first_submitted_at, created_at)) * 0.75),
            GREATEST(COALESCE(first_submitted_at, created_at), sla_due_at - INTERVAL '4 hours')
        )
    )
WHERE sla_due_at IS NOT NULL
  AND (sla_breach_at IS NULL OR sla_warning_at IS NULL);

CREATE INDEX IF NOT EXISTS idx_approval_items_sla_scan
    ON approval_items (tenant_id, status, sla_warning_at, sla_breach_at)
    WHERE status IN ('PENDING', 'ESCALATED') AND sla_paused_at IS NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_approval_items_sla_scan;

ALTER TABLE approval_items
    DROP COLUMN IF EXISTS sla_breached_at,
    DROP COLUMN IF EXISTS sla_warning_sent_at,
    DROP COLUMN IF EXISTS sla_breach_at,
    DROP COLUMN IF EXISTS sla_warning_at;
SQL);
    }
};
