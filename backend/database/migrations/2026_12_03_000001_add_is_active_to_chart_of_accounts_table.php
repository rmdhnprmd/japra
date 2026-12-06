<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP chart of accounts migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE chart_of_accounts
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP chart of accounts migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE chart_of_accounts
    DROP COLUMN IF EXISTS is_active;
SQL);
    }
};
