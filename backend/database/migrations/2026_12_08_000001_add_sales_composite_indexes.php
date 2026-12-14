<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP sales composite indexes migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
CREATE INDEX IF NOT EXISTS idx_sales_quotations_branch_status
    ON sales_quotations (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_quotations_tenant_customer_created
    ON sales_quotations (tenant_id, customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_orders_tenant_customer_created
    ON sales_orders (tenant_id, customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_tenant_customer_created
    ON sales_invoices (tenant_id, customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_tenant_so
    ON sales_invoices (tenant_id, sales_order_id);
CREATE INDEX IF NOT EXISTS idx_credit_notes_tenant_invoice
    ON credit_notes (tenant_id, sales_invoice_id);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_branch_ar_ref_norm
    ON sales_invoices (tenant_id, branch_id, LOWER(BTRIM(ar_payment_reference)));
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP sales composite indexes migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_sales_invoices_branch_ar_ref_norm;
DROP INDEX IF EXISTS idx_credit_notes_tenant_invoice;
DROP INDEX IF EXISTS idx_sales_invoices_tenant_so;
DROP INDEX IF EXISTS idx_sales_invoices_tenant_customer_created;
DROP INDEX IF EXISTS idx_sales_orders_tenant_customer_created;
DROP INDEX IF EXISTS idx_sales_quotations_tenant_customer_created;
DROP INDEX IF EXISTS idx_sales_quotations_branch_status;
SQL);
    }
};
