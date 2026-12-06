<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP digital signature migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE sales_quotations
    ADD COLUMN IF NOT EXISTS creator_signature TEXT NULL,
    ADD COLUMN IF NOT EXISTS creator_signed_at TIMESTAMPTZ NULL;

ALTER TABLE sales_orders
    ADD COLUMN IF NOT EXISTS creator_signature TEXT NULL,
    ADD COLUMN IF NOT EXISTS creator_signed_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS approver_signature TEXT NULL,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP digital signature migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE sales_orders
    DROP COLUMN IF EXISTS approved_at,
    DROP COLUMN IF EXISTS approver_signature,
    DROP COLUMN IF EXISTS creator_signed_at,
    DROP COLUMN IF EXISTS creator_signature;

ALTER TABLE sales_quotations
    DROP COLUMN IF EXISTS creator_signed_at,
    DROP COLUMN IF EXISTS creator_signature;
SQL);
    }
};
