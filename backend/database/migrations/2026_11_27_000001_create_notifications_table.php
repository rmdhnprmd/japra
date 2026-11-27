<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP notifications migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
CREATE TABLE notifications (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    category VARCHAR(40) NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'INFO',
    title VARCHAR(180) NOT NULL,
    body TEXT NOT NULL,
    action_url VARCHAR(255) NULL,
    target_type VARCHAR(80) NULL,
    target_id UUID NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_notifications_category CHECK (category IN ('APPROVAL', 'SECURITY', 'POS_SYNC', 'INVENTORY', 'SYSTEM')),
    CONSTRAINT chk_notifications_severity CHECK (severity IN ('INFO', 'WARNING', 'DANGER', 'SUCCESS'))
);

CREATE INDEX idx_notifications_user_unread
    ON notifications (tenant_id, user_id, read_at, created_at DESC);

CREATE INDEX idx_notifications_tenant_created
    ON notifications (tenant_id, created_at DESC);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON notifications;
CREATE POLICY tenant_isolation_policy ON notifications
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP TRIGGER IF EXISTS trg_notifications_no_truncate ON notifications;
CREATE TRIGGER trg_notifications_no_truncate
    BEFORE TRUNCATE ON notifications
    FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();

REVOKE ALL PRIVILEGES ON TABLE notifications FROM PUBLIC, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE notifications TO app_runtime;
GRANT SELECT, DELETE ON TABLE notifications TO app_compliance_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE notifications TO app_super_admin;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP notifications migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
DROP TRIGGER IF EXISTS trg_notifications_no_truncate ON notifications;
DROP TABLE IF EXISTS notifications CASCADE;
SQL);
    }
};
