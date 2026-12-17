<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS track_batches BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS use_bins BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE products
SET track_batches = TRUE
WHERE track_batch_expiry = TRUE AND track_batches = FALSE;

ALTER TABLE branches
    ADD COLUMN IF NOT EXISTS use_bins BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE stock_movements
    ADD COLUMN IF NOT EXISTS batch_id UUID NULL REFERENCES inventory_batches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_stock_movements_batch_bin
    ON stock_movements (tenant_id, batch_id, bin_id);

ALTER TABLE goods_received_note_lines
    ADD COLUMN IF NOT EXISTS batch_id UUID NULL REFERENCES inventory_batches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS batch_number VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS expiry_date DATE NULL;

ALTER TABLE delivery_order_lines
    ADD COLUMN IF NOT EXISTS batch_id UUID NULL REFERENCES inventory_batches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS batch_allocations_json JSONB NULL;

ALTER TABLE branch_transfer_lines
    ADD COLUMN IF NOT EXISTS batch_id UUID NULL REFERENCES inventory_batches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS destination_bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS batch_number VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS expiry_date DATE NULL;

ALTER TABLE stock_adjustment_lines
    ADD COLUMN IF NOT EXISTS batch_id UUID NULL REFERENCES inventory_batches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS batch_number VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS expiry_date DATE NULL;

ALTER TABLE pos_order_lines
    ADD COLUMN IF NOT EXISTS batch_id UUID NULL REFERENCES inventory_batches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS bin_id UUID NULL REFERENCES warehouse_bins(id) ON DELETE SET NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE pos_order_lines
    DROP COLUMN IF EXISTS bin_id,
    DROP COLUMN IF EXISTS batch_id;

ALTER TABLE stock_adjustment_lines
    DROP COLUMN IF EXISTS expiry_date,
    DROP COLUMN IF EXISTS batch_number,
    DROP COLUMN IF EXISTS bin_id,
    DROP COLUMN IF EXISTS batch_id;

ALTER TABLE branch_transfer_lines
    DROP COLUMN IF EXISTS expiry_date,
    DROP COLUMN IF EXISTS batch_number,
    DROP COLUMN IF EXISTS destination_bin_id,
    DROP COLUMN IF EXISTS bin_id,
    DROP COLUMN IF EXISTS batch_id;

ALTER TABLE delivery_order_lines
    DROP COLUMN IF EXISTS batch_allocations_json,
    DROP COLUMN IF EXISTS bin_id,
    DROP COLUMN IF EXISTS batch_id;

ALTER TABLE goods_received_note_lines
    DROP COLUMN IF EXISTS expiry_date,
    DROP COLUMN IF EXISTS batch_number,
    DROP COLUMN IF EXISTS bin_id,
    DROP COLUMN IF EXISTS batch_id;

DROP INDEX IF EXISTS idx_stock_movements_batch_bin;

ALTER TABLE stock_movements
    DROP COLUMN IF EXISTS bin_id,
    DROP COLUMN IF EXISTS batch_id;

ALTER TABLE branches
    DROP COLUMN IF EXISTS use_bins;

ALTER TABLE products
    DROP COLUMN IF EXISTS use_bins,
    DROP COLUMN IF EXISTS track_batches;
SQL);
    }
};
