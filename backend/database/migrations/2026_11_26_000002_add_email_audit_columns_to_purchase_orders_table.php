<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP purchase order email audit migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE purchase_orders
    ADD COLUMN IF NOT EXISTS last_emailed_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_emailed_to VARCHAR(255) NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP purchase order email audit migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE purchase_orders
    DROP COLUMN IF EXISTS last_emailed_to,
    DROP COLUMN IF EXISTS last_emailed_at;
SQL);
    }
};
