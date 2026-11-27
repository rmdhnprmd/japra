<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP product categories and POS notes migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
CREATE TABLE product_categories (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    icon_key VARCHAR(32) NOT NULL DEFAULT 'general',
    sort_order INT NOT NULL DEFAULT 0,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_product_categories_tenant_slug UNIQUE (tenant_id, slug),
    CONSTRAINT chk_product_categories_icon_key CHECK (
        icon_key IN ('food', 'drink', 'coffee', 'bakery', 'grocery', 'retail', 'service', 'general')
    )
);

CREATE INDEX idx_product_categories_tenant_sort
    ON product_categories (tenant_id, sort_order, name);

ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_categories FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON product_categories;
CREATE POLICY tenant_isolation_policy ON product_categories
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP TRIGGER IF EXISTS trg_product_categories_no_truncate ON product_categories;
CREATE TRIGGER trg_product_categories_no_truncate
    BEFORE TRUNCATE ON product_categories
    FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();

REVOKE ALL PRIVILEGES ON TABLE product_categories FROM PUBLIC, app_runtime, app_audit_writer, app_compliance_worker, app_auth_lookup, app_platform_auth, app_platform_cms, app_super_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE product_categories TO app_runtime;
GRANT SELECT, DELETE ON TABLE product_categories TO app_compliance_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE product_categories TO app_super_admin;

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS category_id UUID NULL REFERENCES product_categories(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS short_description VARCHAR(160) NULL,
    ADD COLUMN IF NOT EXISTS image_data_url TEXT NULL,
    ADD COLUMN IF NOT EXISTS image_updated_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_products_tenant_category
    ON products (tenant_id, category_id);

ALTER TABLE pos_order_lines
    ADD COLUMN IF NOT EXISTS note VARCHAR(160) NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP product categories and POS notes migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE pos_order_lines
    DROP COLUMN IF EXISTS note;

DROP INDEX IF EXISTS idx_products_tenant_category;

ALTER TABLE products
    DROP COLUMN IF EXISTS image_updated_at,
    DROP COLUMN IF EXISTS image_data_url,
    DROP COLUMN IF EXISTS short_description,
    DROP COLUMN IF EXISTS category_id;

DROP TRIGGER IF EXISTS trg_product_categories_no_truncate ON product_categories;
DROP TABLE IF EXISTS product_categories CASCADE;
SQL);
    }
};
