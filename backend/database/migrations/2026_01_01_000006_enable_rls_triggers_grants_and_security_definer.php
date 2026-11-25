<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP requires PostgreSQL 16+ for FORCE ROW LEVEL SECURITY and immutability triggers.');
        }

        // 1. Enable & Force RLS across every tenant-scoped table
        $tenantTables = [
            'business_units',
            'branches',
            'users',
            'roles',
            'role_user',
            'deputy_assignments',
            'approval_rules',
            'approval_items',
            'work_calendars',
            'tenant_holidays',
            'suppliers',
            'customers',
            'employees',
            'products',
            'product_uoms',
            'branch_product_stocks',
            'stock_movements',
            'stock_opnames',
            'stock_opname_lines',
            'branch_transfers',
            'purchase_orders',
            'goods_received_notes',
            'supplier_bills',
            'sales_quotations',
            'sales_orders',
            'sales_invoices',
            'credit_notes',
            'pos_devices',
            'pos_shifts',
            'pos_shift_events',
            'pos_orders',
            'pos_order_lines',
            'pos_sync_inbox',
            'pos_sync_failed_items',
            'quarantined_offline_batches',
            'pos_quarantined_items',
            'pos_order_anomaly_audits',
            'opname_concurrent_offline_reviews',
            'payroll_batches',
            'employee_shortage_claims',
            'chart_of_accounts',
            'accounting_periods',
            'cash_bank_accounts',
            'journal_entries',
            'journal_entry_lines',
            'activity_logs',
            'tax_compliance_vault',
            'tenant_payment_configs',
            'payment_transactions',
            'payout_batches',
            'payout_batch_items',
        ];

        foreach ($tenantTables as $table) {
            DB::unprepared(<<<SQL
ALTER TABLE {$table} ENABLE ROW LEVEL SECURITY;
ALTER TABLE {$table} FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON {$table};
CREATE POLICY tenant_isolation_policy ON {$table}
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
SQL);
        }

        // 2. Special RLS Policies (Pre-login app_auth_lookup & Independent app_audit_writer)
        DB::unprepared(<<<'SQL'
DROP POLICY IF EXISTS users_auth_lookup_select ON users;
CREATE POLICY users_auth_lookup_select ON users
    AS PERMISSIVE FOR SELECT
    TO app_auth_lookup
    USING (true);

DROP POLICY IF EXISTS activity_logs_audit_writer_insert ON activity_logs;
CREATE POLICY activity_logs_audit_writer_insert ON activity_logs
    AS PERMISSIVE FOR INSERT
    TO app_audit_writer
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
SQL);

        // 3. Immutability, Sample Data Purge, PII Redaction, & Deferred GL Balance Triggers
        DB::unprepared(<<<'SQL'
CREATE OR REPLACE FUNCTION enforce_no_truncate()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Zero Hard-Delete violation: TRUNCATE is strictly prohibited on table %', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION enforce_immutable_audit_tables()
RETURNS TRIGGER AS $$
DECLARE
    current_session_user TEXT := SESSION_USER;
BEGIN
    IF TG_TABLE_NAME = 'platform_audit_logs' THEN
        RAISE EXCEPTION 'Immutability violation: % is strictly prohibited on platform_audit_logs', TG_OP;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF current_session_user = 'app_compliance_worker'
           AND current_setting('app.allow_tenant_hard_purge', true) = 'true'
           AND OLD.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid THEN
            RETURN OLD;
        END IF;

        IF current_session_user = 'app_compliance_worker'
           AND current_setting('app.allow_sample_data_purge', true) = 'true'
           AND OLD.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
           AND (to_jsonb(OLD)->>'is_sample_data')::boolean IS TRUE THEN
            RETURN OLD;
        END IF;

        RAISE EXCEPTION 'Zero Hard-Delete violation: DELETE is strictly prohibited on immutable table %', TG_TABLE_NAME;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF current_session_user = 'app_compliance_worker'
           AND current_setting('app.allow_pii_redaction', true) = 'true' THEN
            IF OLD.id != NEW.id OR OLD.tenant_id != NEW.tenant_id OR OLD.created_at != NEW.created_at THEN
                RAISE EXCEPTION 'Security violation: Primary key, tenant_id, and timestamp cannot be modified during PII redaction on %', TG_TABLE_NAME;
            END IF;

            IF TG_TABLE_NAME = 'pos_orders' THEN
                IF OLD.branch_id != NEW.branch_id OR OLD.total_amount != NEW.total_amount OR OLD.status IS DISTINCT FROM NEW.status THEN
                    RAISE EXCEPTION 'Financial integrity violation on pos_orders';
                END IF;
            ELSIF TG_TABLE_NAME = 'journal_entries' THEN
                IF OLD.branch_id != NEW.branch_id OR OLD.posting_date != NEW.posting_date OR OLD.status IS DISTINCT FROM NEW.status THEN
                    RAISE EXCEPTION 'Financial integrity violation on journal_entries';
                END IF;
            ELSIF TG_TABLE_NAME = 'stock_movements' THEN
                IF OLD.branch_id != NEW.branch_id OR OLD.product_id != NEW.product_id OR OLD.qty != NEW.qty THEN
                    RAISE EXCEPTION 'Inventory integrity violation on stock_movements';
                END IF;
            ELSIF TG_TABLE_NAME = 'activity_logs' THEN
                IF OLD.actor_id IS DISTINCT FROM NEW.actor_id
                   OR OLD.event_type IS DISTINCT FROM NEW.event_type
                   OR OLD.rule_code IS DISTINCT FROM NEW.rule_code
                   OR OLD.target_type IS DISTINCT FROM NEW.target_type
                   OR OLD.target_id IS DISTINCT FROM NEW.target_id THEN
                    RAISE EXCEPTION 'Audit integrity violation on activity_logs: only JSONB PII payload may be redacted';
                END IF;
            END IF;

            RETURN NEW;
        END IF;

        RAISE EXCEPTION 'Immutability violation: UPDATE is strictly prohibited on immutable table %', TG_TABLE_NAME;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION verify_journal_entry_balanced()
RETURNS TRIGGER AS $$
DECLARE
    v_diff NUMERIC(19, 4);
BEGIN
    SELECT COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0)
      INTO v_diff
      FROM journal_entry_lines
     WHERE journal_entry_id = NEW.journal_entry_id;

    IF v_diff <> 0 THEN
        RAISE EXCEPTION 'Unbalanced journal entry %: debit-credit diff = %', NEW.journal_entry_id, v_diff;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_verify_journal_balanced
    AFTER INSERT ON journal_entry_lines
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION verify_journal_entry_balanced();
SQL);

        $immutableTables = [
            'pos_orders',
            'pos_order_lines',
            'stock_movements',
            'journal_entries',
            'journal_entry_lines',
            'activity_logs',
            'pos_shift_events',
            'platform_audit_logs',
        ];

        foreach ($immutableTables as $table) {
            DB::unprepared(<<<SQL
DROP TRIGGER IF EXISTS trg_immutable_{$table} ON {$table};
CREATE TRIGGER trg_immutable_{$table}
    BEFORE UPDATE OR DELETE ON {$table}
    FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();

DROP TRIGGER IF EXISTS trg_no_truncate_{$table} ON {$table};
CREATE TRIGGER trg_no_truncate_{$table}
    BEFORE TRUNCATE ON {$table}
    FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
SQL);
        }

        // 4. Pre-RLS SECURITY DEFINER Functions (Owned by japra_owner WITH NOLOGIN BYPASSRLS)
        DB::unprepared(<<<'SQL'
GRANT SELECT ON tenant_payment_configs, payment_transactions, payout_batch_items, payout_batches, payroll_batches TO japra_owner;

SET ROLE japra_owner;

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

    IF v_sub_account_tenant_id IS NOT NULL AND v_tx_tenant_id IS NOT NULL
       AND v_sub_account_tenant_id <> v_tx_tenant_id THEN
        RETURN NULL;
    END IF;

    RETURN COALESCE(v_sub_account_tenant_id, v_tx_tenant_id);
END;
$$;
REVOKE ALL ON FUNCTION resolve_xendit_webhook_tenant(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_xendit_webhook_tenant(TEXT, TEXT, TEXT) TO app_runtime;

CREATE OR REPLACE FUNCTION resolve_auditor_payroll_oversight(p_challenge_hash VARCHAR(64))
RETURNS TABLE (
    tenant_id UUID,
    payroll_batch_id UUID,
    status VARCHAR(40),
    auditor_challenge_expires_at TIMESTAMPTZ,
    auditor_challenge_consumed_at TIMESTAMPTZ
)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT pb.tenant_id, pb.id, pb.status,
           pb.auditor_challenge_expires_at, pb.auditor_challenge_consumed_at
      FROM payroll_batches pb
     WHERE pb.auditor_challenge_hash = p_challenge_hash
     LIMIT 1;
$$;
REVOKE ALL ON FUNCTION resolve_auditor_payroll_oversight(VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_auditor_payroll_oversight(VARCHAR) TO app_runtime;

RESET ROLE;
SQL);

        // 5. Least-Privilege 9-Role Grant Matrix (Tech 04 §2 & §6, Tech 09 §7)
        DB::unprepared(<<<'SQL'
-- Reset PUBLIC & non-migrator table privileges first
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM PUBLIC, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;

-- A. app_runtime (Operational Octane/Horizon runtime — NOBYPASSRLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON
    business_units, branches, users, roles, role_permission, role_user,
    deputy_assignments, approval_rules, approval_items, work_calendars, tenant_holidays,
    suppliers, customers, employees, products, product_uoms, branch_product_stocks,
    stock_opnames, stock_opname_lines, branch_transfers,
    purchase_orders, goods_received_notes, supplier_bills,
    sales_quotations, sales_orders, sales_invoices, credit_notes,
    pos_devices, pos_shifts, pos_sync_inbox, pos_sync_failed_items,
    quarantined_offline_batches, pos_quarantined_items,
    pos_order_anomaly_audits, opname_concurrent_offline_reviews,
    payroll_batches, employee_shortage_claims,
    chart_of_accounts, accounting_periods, cash_bank_accounts, tax_compliance_vault,
    tenant_payment_configs, payment_transactions, payout_batches, payout_batch_items,
    sessions, password_reset_tokens, personal_access_tokens,
    cache, cache_locks, jobs, job_batches, failed_jobs
TO app_runtime;

GRANT USAGE, SELECT ON SEQUENCE personal_access_tokens_id_seq, jobs_id_seq, failed_jobs_id_seq TO app_runtime;

GRANT SELECT ON plans, system_holidays, permissions, tenants, public_site_contents TO app_runtime;
GRANT INSERT ON demo_requests TO app_runtime;
GRANT SELECT, INSERT, UPDATE ON payment_webhook_events TO app_runtime;

-- Append-only tables: SELECT & INSERT ONLY for app_runtime (NEVER UPDATE/DELETE/TRUNCATE)
GRANT SELECT, INSERT ON
    pos_orders, pos_order_lines, stock_movements, journal_entries, journal_entry_lines, activity_logs, pos_shift_events
TO app_runtime;

-- B. app_audit_writer (Independent persistent audit channel — INSERT-only on activity_logs)
GRANT INSERT ON activity_logs TO app_audit_writer;

-- C. app_compliance_worker (UU PDP Redaction, Trial Sample Data Purge, & Tiered Hard Purge)
GRANT SELECT ON tenants, branches, business_units TO app_compliance_worker;
GRANT SELECT, UPDATE, DELETE ON
    users, employees, customers, suppliers, pos_orders, journal_entries, stock_movements,
    activity_logs, payout_batch_items, payment_transactions, pos_sync_inbox, quarantined_offline_batches
TO app_compliance_worker;
GRANT SELECT, DELETE ON
    pos_order_lines, journal_entry_lines, pos_shift_events,
    approval_items, products, product_uoms, branch_product_stocks,
    stock_opnames, stock_opname_lines, branch_transfers,
    purchase_orders, goods_received_notes, supplier_bills,
    sales_quotations, sales_orders, sales_invoices, credit_notes,
    pos_devices, pos_shifts, pos_sync_failed_items, pos_quarantined_items,
    pos_order_anomaly_audits, opname_concurrent_offline_reviews,
    payroll_batches, employee_shortage_claims, payout_batches,
    chart_of_accounts, accounting_periods, cash_bank_accounts,
    tax_compliance_vault, tenant_payment_configs,
    roles, role_user, deputy_assignments, approval_rules, work_calendars, tenant_holidays
TO app_compliance_worker;

-- D. app_auth_lookup (Narrow pre-login credential lookup for Tab 1 & Tab 2)
GRANT SELECT (id, slug, status) ON tenants TO app_auth_lookup;
GRANT SELECT (
    id, tenant_id, branch_id, email, username, staff_id,
    password_hash, pos_pin_hash, context_version, status, is_mfa_enabled
) ON users TO app_auth_lookup;

-- E. app_platform_auth (admin.japra.com internal authentication ONLY — zero tenant access)
GRANT SELECT ON platform_users TO app_platform_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON platform_personal_access_tokens TO app_platform_auth;

-- F. app_platform_cms (Public CMS Option B ONLY — zero tenant access)
GRANT SELECT, INSERT, UPDATE, DELETE ON public_site_contents TO app_platform_cms;
GRANT SELECT, INSERT ON platform_audit_logs TO app_platform_cms;

-- G. app_super_admin (Global Platform Operations — BYPASSRLS, immutable platform_audit_logs)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_super_admin;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_super_admin;
REVOKE UPDATE, DELETE, TRUNCATE ON platform_audit_logs FROM PUBLIC, app_runtime, app_platform_cms, app_super_admin, app_compliance_worker;
GRANT SELECT, INSERT ON platform_audit_logs TO app_platform_cms, app_super_admin;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP FUNCTION IF EXISTS resolve_auditor_payroll_oversight(VARCHAR) CASCADE;
DROP FUNCTION IF EXISTS resolve_xendit_webhook_tenant(TEXT, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS verify_journal_entry_balanced() CASCADE;
DROP FUNCTION IF EXISTS enforce_immutable_audit_tables() CASCADE;
DROP FUNCTION IF EXISTS enforce_no_truncate() CASCADE;
SQL);
    }
};

