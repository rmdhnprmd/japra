<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP user quick nav slots migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS quick_nav_slots JSONB NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP user quick nav slots migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE users
    DROP COLUMN IF EXISTS quick_nav_slots;
SQL);
    }
};
