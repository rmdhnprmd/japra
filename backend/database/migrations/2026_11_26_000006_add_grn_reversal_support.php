<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP GRN reversal migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE goods_received_notes
    ADD COLUMN IF NOT EXISTS reversed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reversed_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS reversal_reason TEXT NULL;

ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN (
        'GRN', 'GRN_REVERSAL', 'SALES_DO', 'SALES_RETURN', 'POS_SALE', 'POS_VOID', 'POS_REFUND',
        'OPNAME_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE'
    ));
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP GRN reversal migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN (
        'GRN', 'SALES_DO', 'SALES_RETURN', 'POS_SALE', 'POS_VOID', 'POS_REFUND',
        'OPNAME_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE'
    ));

ALTER TABLE goods_received_notes
    DROP COLUMN IF EXISTS reversal_reason,
    DROP COLUMN IF EXISTS reversed_at,
    DROP COLUMN IF EXISTS reversed_by;
SQL);
    }
};
