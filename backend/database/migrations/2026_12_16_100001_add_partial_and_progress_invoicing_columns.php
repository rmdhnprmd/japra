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
ALTER TABLE sales_order_lines
    ADD COLUMN IF NOT EXISTS invoiced_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (invoiced_qty >= 0);

ALTER TABLE delivery_order_lines
    ADD COLUMN IF NOT EXISTS invoiced_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (invoiced_qty >= 0);

ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS invoice_mode VARCHAR(24) NOT NULL DEFAULT 'FULL'
        CHECK (invoice_mode IN ('FULL', 'DO_BASED', 'PROGRESS_TERMIN')),
    ADD COLUMN IF NOT EXISTS progress_percent NUMERIC(7, 4) NULL
        CHECK (progress_percent IS NULL OR (progress_percent > 0 AND progress_percent <= 100)),
    ADD COLUMN IF NOT EXISTS progress_label VARCHAR(120) NULL;

ALTER TABLE sales_invoice_lines
    ADD COLUMN IF NOT EXISTS delivery_order_line_id UUID NULL REFERENCES delivery_order_lines(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sales_invoice_lines_do_line
    ON sales_invoice_lines (tenant_id, delivery_order_line_id);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_sales_invoice_lines_do_line;

ALTER TABLE sales_invoice_lines
    DROP COLUMN IF EXISTS delivery_order_line_id;

ALTER TABLE sales_invoices
    DROP COLUMN IF EXISTS progress_label,
    DROP COLUMN IF EXISTS progress_percent,
    DROP COLUMN IF EXISTS invoice_mode;

ALTER TABLE delivery_order_lines
    DROP COLUMN IF EXISTS invoiced_qty;

ALTER TABLE sales_order_lines
    DROP COLUMN IF EXISTS invoiced_qty;
SQL);
    }
};
