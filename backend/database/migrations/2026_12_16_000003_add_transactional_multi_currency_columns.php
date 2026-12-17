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
ALTER TABLE sales_quotations
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS foreign_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS base_amount NUMERIC(19, 4) NULL;

UPDATE sales_quotations
SET foreign_amount = total_amount,
    base_amount = total_amount
WHERE foreign_amount IS NULL;

ALTER TABLE sales_orders
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS foreign_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS base_amount NUMERIC(19, 4) NULL;

UPDATE sales_orders
SET foreign_amount = total_amount,
    base_amount = total_amount
WHERE foreign_amount IS NULL;

ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS foreign_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS base_amount NUMERIC(19, 4) NULL;

UPDATE sales_invoices
SET foreign_amount = total_amount,
    base_amount = total_amount
WHERE foreign_amount IS NULL;

ALTER TABLE purchase_orders
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS foreign_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS base_amount NUMERIC(19, 4) NULL;

UPDATE purchase_orders
SET foreign_amount = total_amount,
    base_amount = total_amount
WHERE foreign_amount IS NULL;

ALTER TABLE supplier_bills
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS foreign_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS base_amount NUMERIC(19, 4) NULL;

UPDATE supplier_bills
SET foreign_amount = total_amount,
    base_amount = total_amount
WHERE foreign_amount IS NULL;

ALTER TABLE cash_bank_accounts
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR';

ALTER TABLE ar_receipts
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS foreign_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS base_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS realized_fx_gain_loss NUMERIC(19, 4) NOT NULL DEFAULT 0.0000;

UPDATE ar_receipts
SET foreign_amount = received_amount,
    base_amount = received_amount
WHERE foreign_amount IS NULL;

ALTER TABLE ap_payments
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'IDR',
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1.000000,
    ADD COLUMN IF NOT EXISTS foreign_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS base_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS realized_fx_gain_loss NUMERIC(19, 4) NOT NULL DEFAULT 0.0000;

UPDATE ap_payments
SET foreign_amount = paid_amount,
    base_amount = paid_amount
WHERE foreign_amount IS NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE ap_payments
    DROP COLUMN IF EXISTS realized_fx_gain_loss,
    DROP COLUMN IF EXISTS base_amount,
    DROP COLUMN IF EXISTS foreign_amount,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS currency_code;

ALTER TABLE ar_receipts
    DROP COLUMN IF EXISTS realized_fx_gain_loss,
    DROP COLUMN IF EXISTS base_amount,
    DROP COLUMN IF EXISTS foreign_amount,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS currency_code;

ALTER TABLE cash_bank_accounts
    DROP COLUMN IF EXISTS currency_code;

ALTER TABLE supplier_bills
    DROP COLUMN IF EXISTS base_amount,
    DROP COLUMN IF EXISTS foreign_amount,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS currency_code;

ALTER TABLE purchase_orders
    DROP COLUMN IF EXISTS base_amount,
    DROP COLUMN IF EXISTS foreign_amount,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS currency_code;

ALTER TABLE sales_invoices
    DROP COLUMN IF EXISTS base_amount,
    DROP COLUMN IF EXISTS foreign_amount,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS currency_code;

ALTER TABLE sales_orders
    DROP COLUMN IF EXISTS base_amount,
    DROP COLUMN IF EXISTS foreign_amount,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS currency_code;

ALTER TABLE sales_quotations
    DROP COLUMN IF EXISTS base_amount,
    DROP COLUMN IF EXISTS foreign_amount,
    DROP COLUMN IF EXISTS exchange_rate,
    DROP COLUMN IF EXISTS currency_code;
SQL);
    }
};
