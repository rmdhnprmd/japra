<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP purchase order WhatsApp audit migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE purchase_orders
    ADD COLUMN IF NOT EXISTS last_whatsapp_sent_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_whatsapp_sent_to VARCHAR(40) NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP purchase order WhatsApp audit migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE purchase_orders
    DROP COLUMN IF EXISTS last_whatsapp_sent_to,
    DROP COLUMN IF EXISTS last_whatsapp_sent_at;
SQL);
    }
};
