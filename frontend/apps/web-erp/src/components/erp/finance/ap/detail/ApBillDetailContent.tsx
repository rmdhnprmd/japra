"use client";

import type { ApBillDetailDto, CashBankAccountDto } from "@japra/api-contract";
import Link from "next/link";
import { ApBillPayDrawer } from "@/components/erp/finance/ap/ApBillPayDrawer";
import { ApBillVerifyAndApprovalCard } from "@/components/erp/finance/ap/detail/ApBillVerifyAndApprovalCard";
import { buildSupplierBillAuditEntries } from "@/components/erp/shared/documents/billAuditHelpers";
import { ErpBillLineItemsCard } from "@/components/erp/shared/documents/ErpBillLineItemsCard";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatDateId } from "@/lib/workspace/formatters";

export function buildApBillMetaItems(bill: ApBillDetailDto): ErpDocumentMetaItem[] {
  return [
    {
      label: "Supplier",
      value: bill.supplier_name ?? "—",
      subvalue: bill.branch_name ?? undefined,
    },
    {
      label: "Linked PO",
      value: bill.purchase_order_id ? (
        <Link href={`/purchasing/orders/${bill.purchase_order_id}`} className="text-accent hover:underline">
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
      value: formatDateId(bill.due_date),
      subvalue: `Created by ${bill.created_by_name ?? "Staff"}`,
      mono: true,
    },
  ];
}

export function ApBillDetailSidebar({
  bill,
  subtotal,
  taxAmount,
  outstanding,
}: {
  bill: ApBillDetailDto;
  subtotal: number;
  taxAmount: number;
  outstanding: number;
}) {
  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="AP Settlement & Totals"
        subtotal={subtotal}
        tax={taxAmount}
        total={bill.total_amount}
        extraRows={[
          { label: "Paid Amount", amount: bill.paid_amount, tone: "success" },
          { label: "Open AP Balance", amount: outstanding, tone: "emphasis" },
        ]}
      />
      <ErpDocumentAuditCard
        entries={buildSupplierBillAuditEntries(bill)}
        timeline={bill.audit_timeline}
      />
    </>
  );
}

interface ApBillDetailContentProps {
  bill: ApBillDetailDto;
  branchAccounts: CashBankAccountDto[];
  isPayOpen: boolean;
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  submitting: boolean;
  onCashBankAccountChange: (v: string) => void;
  onPayAmountChange: (v: string) => void;
  onTransferRefChange: (v: string) => void;
  onConfirmPay: () => Promise<void>;
}

export function ApBillDetailContent({
  bill,
  branchAccounts,
  isPayOpen,
  cashBankAccountId,
  payAmount,
  transferRef,
  submitting,
  onCashBankAccountChange,
  onPayAmountChange,
  onTransferRefChange,
  onConfirmPay,
}: ApBillDetailContentProps) {
  return (
    <div className="space-y-4">
      {isPayOpen ? (
        <ErpFormSectionCard title="Record AP Disbursement" headerBorder={false}>
          <ApBillPayDrawer
            bill={bill}
            branchAccounts={branchAccounts}
            cashBankAccountId={cashBankAccountId}
            payAmount={payAmount}
            transferRef={transferRef}
            submitting={submitting}
            onCashBankAccountChange={onCashBankAccountChange}
            onPayAmountChange={onPayAmountChange}
            onTransferRefChange={onTransferRefChange}
            onConfirmPay={() => onConfirmPay()}
          />
        </ErpFormSectionCard>
      ) : null}

      <ApBillVerifyAndApprovalCard bill={bill} />
      <ErpBillLineItemsCard lines={bill.lines} notes={bill.notes} />
    </div>
  );
}
