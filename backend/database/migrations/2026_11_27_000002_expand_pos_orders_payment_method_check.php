<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP POS payment_method migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE pos_orders DROP CONSTRAINT IF EXISTS pos_orders_payment_method_check;
ALTER TABLE pos_orders
    ADD CONSTRAINT pos_orders_payment_method_check
    CHECK (payment_method IN ('CASH', 'QRIS', 'CARD', 'DEBIT_CARD', 'TRANSFER', 'EWALLET', 'SPLIT'));
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP POS payment_method migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE pos_orders DROP CONSTRAINT IF EXISTS pos_orders_payment_method_check;
ALTER TABLE pos_orders
    ADD CONSTRAINT pos_orders_payment_method_check
    CHECK (payment_method IN ('CASH', 'QRIS', 'CARD', 'EWALLET'));
SQL);
    }
};
