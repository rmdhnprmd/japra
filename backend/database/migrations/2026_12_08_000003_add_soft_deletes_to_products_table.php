<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP product soft-delete migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

ALTER TABLE products
    DROP CONSTRAINT IF EXISTS uq_products_tenant_sku;

CREATE UNIQUE INDEX IF NOT EXISTS uq_products_tenant_sku
    ON products (tenant_id, sku)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_products_tenant_active
    ON products (tenant_id, deleted_at, sku);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP product soft-delete migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_products_tenant_active;
DROP INDEX IF EXISTS uq_products_tenant_sku;

ALTER TABLE products
    ADD CONSTRAINT uq_products_tenant_sku UNIQUE (tenant_id, sku);

ALTER TABLE products
    DROP COLUMN IF EXISTS deleted_at;
SQL);
    }
};
