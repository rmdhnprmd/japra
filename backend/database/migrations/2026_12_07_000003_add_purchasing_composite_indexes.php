<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP purchasing composite indexes migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
CREATE INDEX IF NOT EXISTS idx_grn_branch_status_received
    ON goods_received_notes (tenant_id, branch_id, status, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_grn_tenant_po
    ON goods_received_notes (tenant_id, purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_grn_lines_tenant_po_line
    ON goods_received_note_lines (tenant_id, purchase_order_line_id);
CREATE INDEX IF NOT EXISTS idx_supplier_bills_branch_status_created
    ON supplier_bills (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_bills_tenant_supplier_created
    ON supplier_bills (tenant_id, supplier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_bills_tenant_po
    ON supplier_bills (tenant_id, purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_tenant_supplier_created
    ON purchase_orders (tenant_id, supplier_id, created_at DESC);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP purchasing composite indexes migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
DROP INDEX IF EXISTS idx_purchase_orders_tenant_supplier_created;
DROP INDEX IF EXISTS idx_supplier_bills_tenant_po;
DROP INDEX IF EXISTS idx_supplier_bills_tenant_supplier_created;
DROP INDEX IF EXISTS idx_supplier_bills_branch_status_created;
DROP INDEX IF EXISTS idx_grn_lines_tenant_po_line;
DROP INDEX IF EXISTS idx_grn_tenant_po;
DROP INDEX IF EXISTS idx_grn_branch_status_received;
SQL);
    }
};
