<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP Sprint 3A migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
-- 1. Supporting columns on existing Inventory & Purchasing header tables
ALTER TABLE suppliers
    ADD COLUMN IF NOT EXISTS tax_id_npwp VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS payment_terms_days SMALLINT NOT NULL DEFAULT 30,
    ADD COLUMN IF NOT EXISTS bank_code VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS pending_bank_payload JSONB NULL,
    ADD COLUMN IF NOT EXISTS bank_change_status VARCHAR(30) NOT NULL DEFAULT 'NONE';

ALTER TABLE purchase_orders
    ADD COLUMN IF NOT EXISTS expected_delivery_date DATE NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NULL;

ALTER TABLE goods_received_notes
    ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'POSTED',
    ADD COLUMN IF NOT EXISTS notes TEXT NULL;

ALTER TABLE supplier_bills
    ADD COLUMN IF NOT EXISTS vendor_invoice_no VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS tax_invoice_no VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS attachment_key VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NULL;

ALTER TABLE stock_opnames
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NULL;

ALTER TABLE stock_opname_lines
    ADD COLUMN IF NOT EXISTS unit_cost_snapshot NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL;

ALTER TABLE branch_transfers
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS shortage_resolution VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS over_receive_resolution VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS resolution_notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS resolved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ NULL;

-- 2. New Line-Item Tables for Sprint 3A
CREATE TABLE purchase_order_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    ordered_qty NUMERIC(19, 4) NOT NULL CHECK (ordered_qty > 0),
    received_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (received_qty >= 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_po_lines_po ON purchase_order_lines (tenant_id, purchase_order_id);

CREATE TABLE goods_received_note_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    goods_received_note_id UUID NOT NULL REFERENCES goods_received_notes(id) ON DELETE CASCADE,
    purchase_order_line_id UUID NOT NULL REFERENCES purchase_order_lines(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    received_qty NUMERIC(19, 4) NOT NULL CHECK (received_qty >= 0),
    damaged_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (damaged_qty >= 0),
    unit_cost NUMERIC(19, 4) NOT NULL CHECK (unit_cost >= 0),
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_grn_lines_grn ON goods_received_note_lines (tenant_id, goods_received_note_id);

CREATE TABLE supplier_bill_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    supplier_bill_id UUID NOT NULL REFERENCES supplier_bills(id) ON DELETE CASCADE,
    purchase_order_line_id UUID NULL REFERENCES purchase_order_lines(id) ON DELETE SET NULL,
    product_id UUID NULL REFERENCES products(id) ON DELETE SET NULL,
    description VARCHAR(255) NOT NULL,
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_supplier_bill_lines_bill ON supplier_bill_lines (tenant_id, supplier_bill_id);

CREATE TABLE branch_transfer_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_transfer_id UUID NOT NULL REFERENCES branch_transfers(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    requested_qty NUMERIC(19, 4) NOT NULL CHECK (requested_qty > 0),
    dispatched_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (dispatched_qty >= 0),
    received_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (received_qty >= 0),
    unit_cost_snapshot NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_branch_transfer_lines_transfer ON branch_transfer_lines (tenant_id, branch_transfer_id);

-- Performance indexes for Sprint 3A queries
CREATE INDEX IF NOT EXISTS idx_stock_movements_branch_product_time
    ON stock_movements (tenant_id, branch_id, product_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_branch_status
    ON purchase_orders (tenant_id, branch_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_branch_transfers_origin_dest
    ON branch_transfers (tenant_id, origin_branch_id, destination_branch_id, status);
SQL);

        $newTenantTables = [
            'purchase_order_lines',
            'goods_received_note_lines',
            'supplier_bill_lines',
            'branch_transfer_lines',
        ];

        foreach ($newTenantTables as $table) {
            DB::unprepared(<<<SQL
ALTER TABLE {$table} ENABLE ROW LEVEL SECURITY;
ALTER TABLE {$table} FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON {$table};
CREATE POLICY tenant_isolation_policy ON {$table}
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON {$table} TO app_runtime, app_super_admin;
GRANT SELECT, DELETE ON {$table} TO app_compliance_worker;
SQL);
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS branch_transfer_lines CASCADE;
DROP TABLE IF EXISTS supplier_bill_lines CASCADE;
DROP TABLE IF EXISTS goods_received_note_lines CASCADE;
DROP TABLE IF EXISTS purchase_order_lines CASCADE;

ALTER TABLE branch_transfers
    DROP COLUMN IF EXISTS resolved_at,
    DROP COLUMN IF EXISTS resolved_by,
    DROP COLUMN IF EXISTS resolution_notes,
    DROP COLUMN IF EXISTS over_receive_resolution,
    DROP COLUMN IF EXISTS shortage_resolution,
    DROP COLUMN IF EXISTS notes;

ALTER TABLE stock_opname_lines
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS unit_cost_snapshot;

ALTER TABLE stock_opnames
    DROP COLUMN IF EXISTS submitted_at,
    DROP COLUMN IF EXISTS notes;

ALTER TABLE supplier_bills
    DROP COLUMN IF EXISTS submitted_at,
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS attachment_key,
    DROP COLUMN IF EXISTS tax_invoice_no,
    DROP COLUMN IF EXISTS vendor_invoice_no;

ALTER TABLE goods_received_notes
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS status;

ALTER TABLE purchase_orders
    DROP COLUMN IF EXISTS submitted_at,
    DROP COLUMN IF EXISTS notes,
    DROP COLUMN IF EXISTS expected_delivery_date;

ALTER TABLE suppliers
    DROP COLUMN IF EXISTS bank_change_status,
    DROP COLUMN IF EXISTS pending_bank_payload,
    DROP COLUMN IF EXISTS bank_account_holder,
    DROP COLUMN IF EXISTS bank_account_number,
    DROP COLUMN IF EXISTS bank_code,
    DROP COLUMN IF EXISTS payment_terms_days,
    DROP COLUMN IF EXISTS tax_id_npwp;
SQL);
    }
};
