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
CREATE TABLE customer_groups (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    default_discount_percent NUMERIC(6, 2) NOT NULL DEFAULT 0.00
        CHECK (default_discount_percent >= 0 AND default_discount_percent <= 100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_customer_groups_tenant_code UNIQUE (tenant_id, code)
);

CREATE INDEX idx_customer_groups_tenant_active
    ON customer_groups (tenant_id, is_active);

ALTER TABLE customer_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_groups FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON customer_groups
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON customer_groups
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

ALTER TABLE customers
    ADD COLUMN IF NOT EXISTS customer_group_id UUID NULL REFERENCES customer_groups(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_customers_group
    ON customers (tenant_id, customer_group_id);

CREATE TABLE price_lists (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    scope_type VARCHAR(32) NOT NULL DEFAULT 'GENERAL'
        CHECK (scope_type IN ('CUSTOMER_CONTRACT', 'CUSTOMER_GROUP', 'BRANCH', 'GENERAL')),
    customer_id UUID NULL REFERENCES customers(id) ON DELETE CASCADE,
    customer_group_id UUID NULL REFERENCES customer_groups(id) ON DELETE SET NULL,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    valid_from DATE NULL,
    valid_to DATE NULL,
    priority INTEGER NOT NULL DEFAULT 100,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_price_lists_tenant_code UNIQUE (tenant_id, code),
    CONSTRAINT chk_price_lists_dates CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
);

CREATE INDEX idx_price_lists_scope_active
    ON price_lists (tenant_id, scope_type, is_active, currency_code, priority);

ALTER TABLE price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_lists FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON price_lists
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON price_lists
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;

CREATE TABLE price_list_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    price_list_id UUID NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(50) NULL,
    min_qty NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (min_qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    discount_percent NUMERIC(6, 2) NOT NULL DEFAULT 0.00
        CHECK (discount_percent >= 0 AND discount_percent <= 100),
    valid_from DATE NULL,
    valid_to DATE NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_price_list_items_dates CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
);

CREATE INDEX idx_price_list_items_lookup
    ON price_list_items (tenant_id, price_list_id, product_id, min_qty DESC);

ALTER TABLE price_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_list_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON price_list_items
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON price_list_items
TO app_runtime, app_compliance_worker, app_super_admin, japra_owner;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS price_list_items CASCADE;
DROP TABLE IF EXISTS price_lists CASCADE;

DROP INDEX IF EXISTS idx_customers_group;
ALTER TABLE customers
    DROP COLUMN IF EXISTS customer_group_id;

DROP TABLE IF EXISTS customer_groups CASCADE;
SQL);
    }
};
