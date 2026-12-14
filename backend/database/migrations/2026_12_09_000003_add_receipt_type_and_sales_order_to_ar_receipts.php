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
ALTER TABLE ar_receipts
    ADD COLUMN IF NOT EXISTS receipt_type VARCHAR(30) NOT NULL DEFAULT 'INVOICE_PAYMENT',
    ADD COLUMN IF NOT EXISTS sales_order_id UUID NULL REFERENCES sales_orders(id) ON DELETE SET NULL;

ALTER TABLE ar_receipts DROP CONSTRAINT IF EXISTS chk_ar_receipts_type;
ALTER TABLE ar_receipts
    ADD CONSTRAINT chk_ar_receipts_type CHECK (receipt_type IN ('INVOICE_PAYMENT', 'MULTI_INVOICE', 'CUSTOMER_DEPOSIT'));

CREATE INDEX IF NOT EXISTS idx_ar_receipts_sales_order
    ON ar_receipts (tenant_id, sales_order_id)
    WHERE sales_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ar_receipts_type
    ON ar_receipts (tenant_id, receipt_type, payment_date DESC);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_ar_receipts_type;
DROP INDEX IF EXISTS idx_ar_receipts_sales_order;
ALTER TABLE ar_receipts DROP CONSTRAINT IF EXISTS chk_ar_receipts_type;
ALTER TABLE ar_receipts
    DROP COLUMN IF EXISTS sales_order_id,
    DROP COLUMN IF EXISTS receipt_type;
SQL);
    }
};
