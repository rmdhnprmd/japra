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
CREATE TABLE user_dashboard_preferences (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    view_mode VARCHAR(32) NOT NULL CHECK (view_mode IN ('EXECUTIVE_TA', 'BRANCH_MANAGER', 'OPERATIONAL_STAFF')),
    widgets_layout JSONB NOT NULL DEFAULT '[]'::jsonb,
    quick_access JSONB NOT NULL DEFAULT '{"enabled": true, "items": null}'::jsonb,
    schema_version SMALLINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_dashboard_prefs_scope UNIQUE (tenant_id, user_id, view_mode)
);

CREATE INDEX idx_user_dashboard_prefs_lookup
    ON user_dashboard_preferences (tenant_id, user_id, view_mode);

ALTER TABLE user_dashboard_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_dashboard_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON user_dashboard_preferences
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON user_dashboard_preferences
    TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS user_dashboard_preferences CASCADE;
SQL);
    }
};
