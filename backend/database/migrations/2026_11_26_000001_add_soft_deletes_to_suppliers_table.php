<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP supplier soft-delete migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE suppliers
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

ALTER TABLE suppliers
    DROP CONSTRAINT IF EXISTS uq_suppliers_tenant_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_tenant_code
    ON suppliers (tenant_id, code)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_suppliers_tenant_active
    ON suppliers (tenant_id, deleted_at, name);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP supplier soft-delete migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_suppliers_tenant_active;
DROP INDEX IF EXISTS uq_suppliers_tenant_code;

ALTER TABLE suppliers
    ADD CONSTRAINT uq_suppliers_tenant_code UNIQUE (tenant_id, code);

ALTER TABLE suppliers
    DROP COLUMN IF EXISTS deleted_at;
SQL);
    }
};
