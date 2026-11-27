<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP user avatar migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS avatar_data_url TEXT NULL,
    ADD COLUMN IF NOT EXISTS avatar_updated_at TIMESTAMPTZ NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP user avatar migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE users
    DROP COLUMN IF EXISTS avatar_updated_at,
    DROP COLUMN IF EXISTS avatar_data_url;
SQL);
    }
};
