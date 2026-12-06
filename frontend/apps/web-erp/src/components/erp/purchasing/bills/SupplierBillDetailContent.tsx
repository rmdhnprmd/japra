"use client";

import type { SupplierBillDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { buildSupplierBillAuditEntries } from "@/components/erp/shared/documents/billAuditHelpers";
import { ErpBillLineItemsCard } from "@/components/erp/shared/documents/ErpBillLineItemsCard";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";

export function buildSupplierBillMetaItems(bill: SupplierBillDetailDto): ErpDocumentMetaItem[] {
  return [
    {
      label: "Supplier",
      value: bill.supplier_name ?? "—",
      subvalue: bill.branch_name ?? undefined,
    },
    {
      label: "Linked PO",
      value: bill.purchase_order_id ? (
        <Link
          href={`/purchasing/orders/${bill.purchase_order_id}`}
          className="text-accent hover:underline"
        >
          {bill.po_number ?? bill.purchase_order_id}
        </Link>
      ) : (
        "Standalone Bill"
      ),
      mono: Boolean(bill.purchase_order_id),
    },
    {
      label: "Vendor & Tax Ref",
      value: bill.vendor_invoice_no ?? "No vendor ref",
      subvalue: bill.tax_invoice_no ? `Faktur Pajak: ${bill.tax_invoice_no}` : undefined,
      mono: true,
    },
    {
      label: "Due Date",
      value: bill.due_date ?? "—",
      subvalue: `Created by ${bill.created_by_name ?? "Staff"}`,
      mono: true,
    },
  ];
}

export function SupplierBillDetailSidebar({
  bill,
  subtotal,
  taxAmount,
  outstanding,
}: {
  bill: SupplierBillDetailDto;
  subtotal: number;
  taxAmount: number;
  outstanding: number;
}) {
  const auditEntries = buildSupplierBillAuditEntries(bill);

  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="Payment & Totals"
        subtotal={subtotal}
        tax={taxAmount}
        total={bill.total_amount}
        extraRows={[
          { label: "Paid Amount", amount: bill.paid_amount, tone: "success" },
          { label: "Outstanding", amount: outstanding, tone: "emphasis" },
        ]}
      />
      <ErpDocumentAuditCard entries={auditEntries} timeline={bill.audit_timeline} />
    </>
  );
}

export function SupplierBillDetailLinesCard({ bill }: { bill: SupplierBillDetailDto }) {
  return <ErpBillLineItemsCard lines={bill.lines} notes={bill.notes} />;
}
