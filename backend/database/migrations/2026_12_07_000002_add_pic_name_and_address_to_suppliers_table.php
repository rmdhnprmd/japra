<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP supplier PIC and address migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE suppliers
    ADD COLUMN IF NOT EXISTS pic_name VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS address VARCHAR(500) NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP supplier PIC and address migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE suppliers
    DROP COLUMN IF EXISTS address,
    DROP COLUMN IF EXISTS pic_name;
SQL);
    }
};
