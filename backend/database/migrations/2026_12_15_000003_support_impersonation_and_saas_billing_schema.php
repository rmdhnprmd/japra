<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP billing & support impersonation migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
-- 1. Support Impersonation Read-Only approval, TTL & handoff consumption columns (L2-PLAT-02)
ALTER TABLE platform_support_sessions DROP CONSTRAINT IF EXISTS platform_support_sessions_status_check;
ALTER TABLE platform_support_sessions
    ADD CONSTRAINT platform_support_sessions_status_check
    CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ACTIVE', 'EXPIRED', 'REVOKED'));

ALTER TABLE platform_support_sessions
    ADD COLUMN IF NOT EXISTS operator_name VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS operator_email VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS requested_duration_minutes INT NOT NULL DEFAULT 60
        CHECK (requested_duration_minutes BETWEEN 15 AND 60),
    ADD COLUMN IF NOT EXISTS approval_expires_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS rejected_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS handoff_consumed_at TIMESTAMPTZ NULL;

-- 2. Tenant billing lifecycle, dunning & trial-vs-paid classification columns (L2-PLAT-03 / L2-WKS-02)
ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(20) NOT NULL DEFAULT 'MONTHLY'
        CHECK (billing_cycle IN ('MONTHLY', 'ANNUAL')),
    ADD COLUMN IF NOT EXISTS subscription_started_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS current_period_start TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS grace_period_started_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_dunning_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS dunning_level SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS has_ever_paid BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. SaaS Subscription Invoices: Xendit checkout fields + Tenant FORCE RLS isolation
ALTER TABLE platform_subscription_invoices
    ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(20) NOT NULL DEFAULT 'MONTHLY'
        CHECK (billing_cycle IN ('MONTHLY', 'ANNUAL')),
    ADD COLUMN IF NOT EXISTS branch_count INT NOT NULL DEFAULT 1
        CHECK (branch_count >= 1),
    ADD COLUMN IF NOT EXISTS addon_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS xendit_invoice_id VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS xendit_external_id VARCHAR(120) NULL UNIQUE,
    ADD COLUMN IF NOT EXISTS xendit_invoice_url TEXT NULL,
    ADD COLUMN IF NOT EXISTS xendit_expires_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS payment_channel VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS initiated_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS dunning_count SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_dunning_at TIMESTAMPTZ NULL;

ALTER TABLE platform_subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_subscription_invoices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON platform_subscription_invoices;
CREATE POLICY tenant_isolation_policy ON platform_subscription_invoices
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON platform_subscription_invoices TO app_runtime;
GRANT SELECT, DELETE ON platform_subscription_invoices TO app_compliance_worker;

-- 4. SECURITY DEFINER resolvers (owned by japra_owner) for pre-RLS support handoff & SaaS Xendit webhooks
GRANT SELECT ON platform_support_sessions, platform_users, platform_subscription_invoices TO japra_owner;

SET ROLE japra_owner;

CREATE OR REPLACE FUNCTION resolve_support_handoff_session(p_token_hash VARCHAR(64))
RETURNS TABLE (
    session_id UUID,
    tenant_id UUID,
    platform_user_id UUID,
    operator_name VARCHAR(150),
    operator_email VARCHAR(255),
    status VARCHAR(30),
    requested_duration_minutes INT,
    handoff_expires_at TIMESTAMPTZ,
    session_expires_at TIMESTAMPTZ,
    handoff_consumed_at TIMESTAMPTZ
)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT s.id,
           s.tenant_id,
           s.platform_user_id,
           COALESCE(s.operator_name, p.full_name, 'Japra Support')::varchar(150),
           COALESCE(s.operator_email, p.email, '')::varchar(255),
           s.status,
           s.requested_duration_minutes,
           s.handoff_expires_at,
           s.session_expires_at,
           s.handoff_consumed_at
      FROM platform_support_sessions s
      LEFT JOIN platform_users p ON p.id = s.platform_user_id
     WHERE s.handoff_token_hash = p_token_hash
     LIMIT 1;
$$;
REVOKE ALL ON FUNCTION resolve_support_handoff_session(VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_support_handoff_session(VARCHAR) TO app_runtime;

CREATE OR REPLACE FUNCTION resolve_xendit_webhook_tenant(
    p_xendit_business_id TEXT,
    p_external_id TEXT,
    p_provider_tx_id TEXT
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_sub_account_tenant_id UUID;
    v_tx_tenant_id UUID;
    v_external_uuid UUID;
BEGIN
    IF p_xendit_business_id IS NOT NULL THEN
        SELECT tenant_id INTO v_sub_account_tenant_id
          FROM tenant_payment_configs
         WHERE xendit_sub_account_id = p_xendit_business_id
         LIMIT 1;
    END IF;

    IF p_external_id IS NOT NULL OR p_provider_tx_id IS NOT NULL THEN
        SELECT tenant_id INTO v_tx_tenant_id
          FROM payment_transactions
         WHERE (p_external_id IS NOT NULL AND xendit_external_id = p_external_id)
            OR (p_provider_tx_id IS NOT NULL AND xendit_id = p_provider_tx_id)
         LIMIT 1;
    END IF;

    IF v_tx_tenant_id IS NULL AND (p_provider_tx_id IS NOT NULL OR p_external_id IS NOT NULL) THEN
        IF p_external_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            v_external_uuid := p_external_id::uuid;
        END IF;
        SELECT tenant_id INTO v_tx_tenant_id
          FROM payout_batch_items
         WHERE (p_provider_tx_id IS NOT NULL AND xendit_disbursement_id = p_provider_tx_id)
            OR (v_external_uuid IS NOT NULL AND id = v_external_uuid)
         LIMIT 1;
    END IF;

    IF v_tx_tenant_id IS NULL AND p_external_id IS NOT NULL THEN
        SELECT tenant_id INTO v_tx_tenant_id
          FROM payout_batches
         WHERE batch_reference = p_external_id
         LIMIT 1;
    END IF;

    IF v_tx_tenant_id IS NULL AND (p_external_id IS NOT NULL OR p_provider_tx_id IS NOT NULL) THEN
        SELECT tenant_id INTO v_tx_tenant_id
          FROM platform_subscription_invoices
         WHERE (p_external_id IS NOT NULL AND xendit_external_id = p_external_id)
            OR (p_provider_tx_id IS NOT NULL AND xendit_invoice_id = p_provider_tx_id)
         LIMIT 1;
    END IF;

    IF v_sub_account_tenant_id IS NOT NULL AND v_tx_tenant_id IS NOT NULL
       AND v_sub_account_tenant_id <> v_tx_tenant_id THEN
        RETURN NULL;
    END IF;

    RETURN COALESCE(v_sub_account_tenant_id, v_tx_tenant_id);
END;
$$;
REVOKE ALL ON FUNCTION resolve_xendit_webhook_tenant(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_xendit_webhook_tenant(TEXT, TEXT, TEXT) TO app_runtime;

RESET ROLE;

-- 5. Seed canonical SaaS Plans catalog idempotently (keeping platform_modules empty for platform admin CRUD)
INSERT INTO plans (id, code, name, monthly_price_per_branch, max_branches, max_business_units, max_pos_devices_per_branch, included_modules, is_active)
VALUES
    ('01950000-0000-7000-8000-000000000001', 'TRIAL', 'Trial (14 Days)', 0.0000, 1, 1, 2, '["POS","MANUFACTURING_BOM_WO","PROJECTS","CRM","ASSET_MAINTENANCE","SALES_CHANNELS"]'::jsonb, TRUE),
    ('01950000-0000-7000-8000-000000000002', 'BASIC', 'Basic', 299000.0000, 4, 2, 2, '["POS"]'::jsonb, TRUE),
    ('01950000-0000-7000-8000-000000000003', 'BUSINESS', 'Business', 649000.0000, 9, 3, 5, '["POS","MANUFACTURING_BOM_WO","PROJECTS","CRM","ASSET_MAINTENANCE","SALES_CHANNELS"]'::jsonb, TRUE),
    ('01950000-0000-7000-8000-000000000004', 'ENTERPRISE', 'Enterprise', 1250000.0000, NULL, NULL, NULL, '["POS","MANUFACTURING_BOM_WO","PROJECTS","CRM","ASSET_MAINTENANCE","SALES_CHANNELS","WAREHOUSE_ADVANCED","MULTI_CURRENCY"]'::jsonb, TRUE),
    ('01950000-0000-7000-8000-000000000005', 'CUSTOM', 'Custom', 0.0000, NULL, NULL, NULL, '["POS","MANUFACTURING_BOM_WO","PROJECTS","CRM","ASSET_MAINTENANCE","SALES_CHANNELS","WAREHOUSE_ADVANCED","MULTI_CURRENCY"]'::jsonb, TRUE)
ON CONFLICT (code) DO NOTHING;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP billing & support impersonation migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
SET ROLE japra_owner;
DROP FUNCTION IF EXISTS resolve_support_handoff_session(VARCHAR) CASCADE;
RESET ROLE;

DROP POLICY IF EXISTS tenant_isolation_policy ON platform_subscription_invoices;
ALTER TABLE platform_subscription_invoices DISABLE ROW LEVEL SECURITY;

ALTER TABLE platform_subscription_invoices
    DROP COLUMN IF EXISTS billing_cycle,
    DROP COLUMN IF EXISTS branch_count,
    DROP COLUMN IF EXISTS addon_modules,
    DROP COLUMN IF EXISTS xendit_invoice_id,
    DROP COLUMN IF EXISTS xendit_external_id,
    DROP COLUMN IF EXISTS xendit_invoice_url,
    DROP COLUMN IF EXISTS xendit_expires_at,
    DROP COLUMN IF EXISTS payment_channel,
    DROP COLUMN IF EXISTS initiated_by_user_id,
    DROP COLUMN IF EXISTS dunning_count,
    DROP COLUMN IF EXISTS last_dunning_at;

ALTER TABLE tenants
    DROP COLUMN IF EXISTS billing_cycle,
    DROP COLUMN IF EXISTS subscription_started_at,
    DROP COLUMN IF EXISTS current_period_start,
    DROP COLUMN IF EXISTS current_period_end,
    DROP COLUMN IF EXISTS grace_period_started_at,
    DROP COLUMN IF EXISTS last_dunning_at,
    DROP COLUMN IF EXISTS dunning_level,
    DROP COLUMN IF EXISTS has_ever_paid;

ALTER TABLE platform_support_sessions
    DROP COLUMN IF EXISTS operator_name,
    DROP COLUMN IF EXISTS operator_email,
    DROP COLUMN IF EXISTS requested_duration_minutes,
    DROP COLUMN IF EXISTS approval_expires_at,
    DROP COLUMN IF EXISTS rejected_by_user_id,
    DROP COLUMN IF EXISTS rejected_at,
    DROP COLUMN IF EXISTS rejection_reason,
    DROP COLUMN IF EXISTS handoff_consumed_at;
SQL);
    }
};
