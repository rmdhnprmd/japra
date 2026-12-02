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
-- 1. Sales Channel Connections (Shopee, Tokopedia, TikTok Shop — Tech 11 §1.3)
CREATE TABLE sales_channel_connections (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    provider VARCHAR(30) NOT NULL CHECK (provider IN ('SHOPEE', 'TOKOPEDIA', 'TIKTOK_SHOP')),
    external_shop_id VARCHAR(100) NOT NULL,
    shop_name VARCHAR(150) NULL,
    encrypted_tokens BYTEA NOT NULL,
    token_expires_at TIMESTAMPTZ NOT NULL,
    buffer_qty INT NOT NULL DEFAULT 0 CHECK (buffer_qty >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'CHANNEL_CONNECTED'
        CHECK (status IN ('CHANNEL_CONNECTED', 'TOKEN_EXPIRED', 'DISCONNECTED')),
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_channel_provider_shop UNIQUE (provider, external_shop_id)
);
CREATE INDEX idx_sales_channel_conn_tenant_branch ON sales_channel_connections (tenant_id, branch_id);

-- 2. Channel SKU Mappings (External SKU/Variant -> Local Product/UoM)
CREATE TABLE channel_sku_mappings (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES sales_channel_connections(id) ON DELETE CASCADE,
    external_sku_id VARCHAR(120) NOT NULL,
    external_variant_id VARCHAR(120) NULL,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    product_uom_id UUID NULL REFERENCES product_uoms(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_channel_sku_mapping UNIQUE NULLS NOT DISTINCT (tenant_id, connection_id, external_sku_id, external_variant_id)
);
CREATE INDEX idx_channel_sku_mappings_product ON channel_sku_mappings (tenant_id, product_id);

-- 3. Sales Channel Orders (Synced Orders, Unmapped Holds, OOS Conflicts, Settlements)
CREATE TABLE sales_channel_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES sales_channel_connections(id) ON DELETE CASCADE,
    external_order_id VARCHAR(120) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ORDER_SYNCED'
        CHECK (status IN ('ORDER_SYNCED', 'UNMAPPED_SKU_HOLD', 'OUT_OF_STOCK_CONFLICT', 'SHIPPED', 'PAYOUT_SETTLED', 'DISPUTED', 'CANCELLED')),
    gross_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    marketplace_fee_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    net_settlement_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    settlement_id VARCHAR(120) NULL,
    tracking_number VARCHAR(120) NULL,
    journal_entry_id UUID NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    settled_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_sales_channel_orders_ext UNIQUE (tenant_id, connection_id, external_order_id),
    CONSTRAINT uq_sales_channel_orders_settlement UNIQUE (tenant_id, connection_id, settlement_id)
);
CREATE INDEX idx_sales_channel_orders_tenant_status ON sales_channel_orders (tenant_id, status, created_at DESC);

-- 4. Global Non-RLS Durable Webhook Inbox (channel_webhook_events)
CREATE TABLE channel_webhook_events (
    id UUID PRIMARY KEY,
    provider VARCHAR(30) NOT NULL,
    event_id VARCHAR(150) NOT NULL,
    external_shop_id VARCHAR(100) NOT NULL,
    resolved_tenant_id UUID NULL,
    payload JSONB NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'RECEIVED'
        CHECK (status IN ('RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED', 'UNMATCHED_SHOP')),
    failure_reason TEXT NULL,
    processed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_channel_webhook_event UNIQUE (provider, event_id)
);
CREATE INDEX idx_channel_webhook_events_status ON channel_webhook_events (status, created_at DESC);

-- 5. FORCE ROW LEVEL SECURITY & tenant_isolation_policy on Tenant Tables
ALTER TABLE sales_channel_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_channel_connections FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON sales_channel_connections
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE channel_sku_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE channel_sku_mappings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON channel_sku_mappings
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE sales_channel_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_channel_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON sales_channel_orders
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- 6. Pre-RLS SECURITY DEFINER Helper (Owned by japra_owner WITH NOLOGIN BYPASSRLS)
GRANT SELECT ON sales_channel_connections TO japra_owner;

SET ROLE japra_owner;

CREATE OR REPLACE FUNCTION resolve_sales_channel_tenant(
    p_provider VARCHAR(30),
    p_external_shop_id VARCHAR(100)
)
RETURNS TABLE (
    tenant_id UUID,
    connection_id UUID,
    branch_id UUID
)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT scc.tenant_id, scc.id AS connection_id, scc.branch_id
      FROM sales_channel_connections scc
     WHERE scc.provider = UPPER(p_provider)
       AND scc.external_shop_id = p_external_shop_id
       AND scc.status <> 'DISCONNECTED'
     LIMIT 1;
$$;
REVOKE ALL ON FUNCTION resolve_sales_channel_tenant(VARCHAR, VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_sales_channel_tenant(VARCHAR, VARCHAR) TO app_runtime;

RESET ROLE;

-- 7. Least-Privilege Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON sales_channel_connections, channel_sku_mappings, sales_channel_orders, channel_webhook_events TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON sales_channel_connections, channel_sku_mappings, sales_channel_orders TO app_compliance_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON sales_channel_connections, channel_sku_mappings, sales_channel_orders, channel_webhook_events TO app_super_admin;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP FUNCTION IF EXISTS resolve_sales_channel_tenant(VARCHAR, VARCHAR);
DROP TABLE IF EXISTS channel_webhook_events CASCADE;
DROP TABLE IF EXISTS sales_channel_orders CASCADE;
DROP TABLE IF EXISTS channel_sku_mappings CASCADE;
DROP TABLE IF EXISTS sales_channel_connections CASCADE;
SQL);
    }
};
