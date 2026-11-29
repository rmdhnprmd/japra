<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP company and unit branding migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS logo_data_url TEXT NULL,
    ADD COLUMN IF NOT EXISTS logo_updated_at TIMESTAMPTZ NULL;

ALTER TABLE business_units
    ADD COLUMN IF NOT EXISTS brand_name VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS logo_data_url TEXT NULL,
    ADD COLUMN IF NOT EXISTS logo_updated_at TIMESTAMPTZ NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP company and unit branding migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE business_units
    DROP COLUMN IF EXISTS logo_updated_at,
    DROP COLUMN IF EXISTS logo_data_url,
    DROP COLUMN IF EXISTS brand_name;

ALTER TABLE tenants
    DROP COLUMN IF EXISTS logo_updated_at,
    DROP COLUMN IF EXISTS logo_data_url;
SQL);
    }
};
