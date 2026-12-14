<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP product categories icon expansion migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE product_categories
    DROP CONSTRAINT IF EXISTS chk_product_categories_icon_key;

ALTER TABLE product_categories
    ADD CONSTRAINT chk_product_categories_icon_key CHECK (
        icon_key IN (
            'food',
            'drink',
            'coffee',
            'bakery',
            'grocery',
            'retail',
            'service',
            'general',
            'electronics',
            'fashion',
            'beauty',
            'health',
            'home',
            'hardware',
            'automotive',
            'stationery'
        )
    );
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP product categories icon expansion migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE product_categories
    DROP CONSTRAINT IF EXISTS chk_product_categories_icon_key;

ALTER TABLE product_categories
    ADD CONSTRAINT chk_product_categories_icon_key CHECK (
        icon_key IN ('food', 'drink', 'coffee', 'bakery', 'grocery', 'retail', 'service', 'general')
    );
SQL);
    }
};
