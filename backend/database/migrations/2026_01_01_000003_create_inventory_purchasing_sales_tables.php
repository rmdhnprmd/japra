<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
-- Master Parties, Inventory, Purchasing, & B2B Sales Tables

CREATE TABLE suppliers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(60) NOT NULL,
    name VARCHAR(200) NOT NULL,
    contact_email VARCHAR(255) NULL,
    phone_number VARCHAR(40) NULL,
    pseudonym_id CHAR(64) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_suppliers_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE customers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(60) NOT NULL,
    name VARCHAR(200) NOT NULL,
    contact_email VARCHAR(255) NULL,
    phone_number VARCHAR(40) NULL,
    pseudonym_id CHAR(64) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_customers_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE employees (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    employee_code VARCHAR(60) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    contact_email VARCHAR(255) NULL,
    bank_code VARCHAR(30) NULL,
    bank_account_number VARCHAR(50) NULL,
    monthly_base_salary NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_executive BOOLEAN NOT NULL DEFAULT FALSE,
    pseudonym_id CHAR(64) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_employees_tenant_code UNIQUE (tenant_id, employee_code)
);

CREATE TABLE products (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    business_unit_id UUID NOT NULL REFERENCES business_units(id) ON DELETE CASCADE,
    sku VARCHAR(80) NOT NULL,
    barcode VARCHAR(100) NULL,
    name VARCHAR(200) NOT NULL,
    base_uom VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    default_sell_price NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    is_stock_tracked BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_products_tenant_sku UNIQUE (tenant_id, sku)
);

CREATE TABLE product_uoms (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL,
    conversion_to_base NUMERIC(19, 4) NOT NULL CHECK (conversion_to_base > 0),
    barcode VARCHAR(100) NULL,
    sell_price_override NUMERIC(19, 4) NULL,
    CONSTRAINT uq_product_uoms UNIQUE (tenant_id, product_id, uom_name)
);

CREATE TABLE branch_product_stocks (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    on_hand_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    committed_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    in_transit_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    avg_unit_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    branch_sell_price_override NUMERIC(19, 4) NULL,
    min_reorder_level NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    rack_location VARCHAR(60) NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_branch_product_stocks UNIQUE (tenant_id, branch_id, product_id)
);

-- Append-Only Inventory Ledger
CREATE TABLE stock_movements (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    movement_type VARCHAR(40) NOT NULL
        CHECK (movement_type IN ('GRN', 'SALES_DO', 'POS_SALE', 'POS_VOID', 'POS_REFUND', 'OPNAME_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE')),
    reference_type VARCHAR(50) NOT NULL,
    reference_id UUID NOT NULL,
    qty NUMERIC(19, 4) NOT NULL,
    unit_cost NUMERIC(19, 4) NOT NULL,
    balance_after NUMERIC(19, 4) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE stock_opnames (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    opname_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS'
        CHECK (status IN ('IN_PROGRESS', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED')),
    started_at TIMESTAMPTZ NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_stock_opnames_number UNIQUE (tenant_id, opname_number)
);

CREATE TABLE stock_opname_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    stock_opname_id UUID NOT NULL REFERENCES stock_opnames(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    counted_at_snapshot_qty NUMERIC(19, 4) NOT NULL,
    counted_qty NUMERIC(19, 4) NOT NULL,
    adjustment_variance NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    counted_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE branch_transfers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    transfer_number VARCHAR(60) NOT NULL,
    transfer_scope VARCHAR(30) NOT NULL DEFAULT 'INTERNAL_UNIT'
        CHECK (transfer_scope IN ('INTERNAL_UNIT', 'INTER_UNIT_REQUISITION', 'EMERGENCY_RELOCATION')),
    origin_branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    destination_branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'IN_TRANSIT', 'RECEIVED', 'SHORTAGE_ESCALATED', 'OVER_RECEIVED', 'RESOLVED', 'CANCELLED')),
    dispatched_at TIMESTAMPTZ NULL,
    received_at TIMESTAMPTZ NULL,
    bap_attachment_key VARCHAR(255) NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dispatched_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    received_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_branch_transfers_number UNIQUE (tenant_id, transfer_number)
);

CREATE TABLE purchase_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    po_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED', 'CANCELLED')),
    total_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    idempotency_key UUID NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_po_tenant_number UNIQUE (tenant_id, po_number),
    CONSTRAINT uq_po_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE goods_received_notes (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    grn_number VARCHAR(60) NOT NULL,
    vendor_delivery_no VARCHAR(100) NULL,
    received_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_grn_tenant_number UNIQUE (tenant_id, grn_number)
);

CREATE TABLE supplier_bills (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    purchase_order_id UUID NULL REFERENCES purchase_orders(id) ON DELETE SET NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    bill_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'APPROVED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED')),
    total_amount NUMERIC(19, 4) NOT NULL,
    paid_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    due_date DATE NOT NULL,
    idempotency_key UUID NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_bills_tenant_number UNIQUE (tenant_id, bill_number),
    CONSTRAINT uq_bills_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE sales_quotations (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    quotation_number VARCHAR(60) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED')),
    valid_until DATE NOT NULL,
    total_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_quotations_number UNIQUE (tenant_id, quotation_number)
);

CREATE TABLE sales_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    so_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'CONFIRMED', 'PARTIALLY_DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED')),
    total_amount NUMERIC(19, 4) NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_so_tenant_number UNIQUE (tenant_id, so_number)
);

CREATE TABLE sales_invoices (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    sales_order_id UUID NULL REFERENCES sales_orders(id) ON DELETE SET NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    invoice_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOIDED')),
    total_amount NUMERIC(19, 4) NOT NULL,
    paid_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    due_date DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ar_verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_invoices_tenant_number UNIQUE (tenant_id, invoice_number)
);

CREATE TABLE credit_notes (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    sales_invoice_id UUID NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
    cn_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'REJECTED')),
    total_amount NUMERIC(19, 4) NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_cn_tenant_number UNIQUE (tenant_id, cn_number)
);
SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
DROP TABLE IF EXISTS credit_notes CASCADE;
DROP TABLE IF EXISTS sales_invoices CASCADE;
DROP TABLE IF EXISTS sales_orders CASCADE;
DROP TABLE IF EXISTS sales_quotations CASCADE;
DROP TABLE IF EXISTS supplier_bills CASCADE;
DROP TABLE IF EXISTS goods_received_notes CASCADE;
DROP TABLE IF EXISTS purchase_orders CASCADE;
DROP TABLE IF EXISTS branch_transfers CASCADE;
DROP TABLE IF EXISTS stock_opname_lines CASCADE;
DROP TABLE IF EXISTS stock_opnames CASCADE;
DROP TABLE IF EXISTS stock_movements CASCADE;
DROP TABLE IF EXISTS branch_product_stocks CASCADE;
DROP TABLE IF EXISTS product_uoms CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS employees CASCADE;
DROP TABLE IF EXISTS customers CASCADE;
DROP TABLE IF EXISTS suppliers CASCADE;
SQL);
    }
};

