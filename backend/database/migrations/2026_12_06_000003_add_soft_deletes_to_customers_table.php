<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP customer soft-delete migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE customers
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

ALTER TABLE customers
    DROP CONSTRAINT IF EXISTS uq_customers_tenant_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_tenant_code
    ON customers (tenant_id, code)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_customers_tenant_active
    ON customers (tenant_id, deleted_at, name);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP customer soft-delete migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_customers_tenant_active;
DROP INDEX IF EXISTS uq_customers_tenant_code;

ALTER TABLE customers
    ADD CONSTRAINT uq_customers_tenant_code UNIQUE (tenant_id, code);

ALTER TABLE customers
    DROP COLUMN IF EXISTS deleted_at;
SQL);
    }
};
