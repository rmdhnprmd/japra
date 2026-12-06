<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP customer PIC/location migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE customers
    ADD COLUMN IF NOT EXISTS pic_name VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS location_name VARCHAR(100) NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP customer PIC/location migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE customers
    DROP COLUMN IF EXISTS location_name,
    DROP COLUMN IF EXISTS pic_name;
SQL);
    }
};
