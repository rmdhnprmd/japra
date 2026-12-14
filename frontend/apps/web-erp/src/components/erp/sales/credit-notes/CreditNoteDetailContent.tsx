"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { ArrowUpRight, FileText, Receipt, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  SalesDetailBranchField,
  SalesDetailCustomerIdentityHeader,
  SalesDetailCustomerPicField,
} from "@/components/erp/sales/shared/SalesDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveOperationChildren } from "@/lib/workspace/ddnsNav";

export { CreditNoteDetailLinesSection } from "./CreditNoteDetailLinesSection";
export { CreditNoteDetailSidebar } from "./CreditNoteDetailSidebar";

/**
 * Renders the customer identity header and overview fields for a credit note detail page.
 */
export function CreditNoteDetailOverviewSection({
  creditNote,
  needsPhysicalReceipt,
}: {
  creditNote: CreditNoteDetailDto;
  needsPhysicalReceipt: boolean;
}) {
  const { context, selectedScope } = useWorkspaceContext();
  const canViewInvoices = resolveOperationChildren(
    context,
    selectedScope,
    "sales",
  ).some((sub) => sub.key === "sales-invoices");
  const receiptStatusBadge = needsPhysicalReceipt ? (
    <ErpStatusBadge
      tone={creditNote.return_received_at ? "mint" : "warning"}
      shape="pill"
    >
      {creditNote.return_received_at ? "Return Received" : "Awaiting Receipt"}
    </ErpStatusBadge>
  ) : null;

  return (
    <section
      aria-label="Customer and credit note overview"
      className="py-7 first:pt-0"
    >
      <SalesDetailCustomerIdentityHeader
        customerId={creditNote.customer_id}
        customerName={creditNote.customer_name}
        customerCode={creditNote.customer_code}
        customerAvatarDataUrl={creditNote.customer_avatar_data_url}
        customerLocationName={creditNote.customer_location_name}
        documentNumber={creditNote.cn_number}
        documentNumberLabel="credit note number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <SalesDetailCustomerPicField
          picName={creditNote.customer_pic_name}
          email={creditNote.customer_email}
          phone={creditNote.customer_phone}
        />

        <ErpDetailField icon={Receipt} label="Source Invoice">
          {canViewInvoices ? (
            <Link
              href={`/sales/invoices/${creditNote.sales_invoice_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>
                {creditNote.invoice_number ?? creditNote.sales_invoice_id}
              </span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            <span className="font-mono text-[13px] font-medium text-ink">
              {creditNote.invoice_number ?? creditNote.sales_invoice_id}
            </span>
          )}
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={creditNote.branch_name}
          branchCode={creditNote.branch_code}
        />

        <ErpDetailField icon={RotateCcw} label="Return Handling">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              {needsPhysicalReceipt
                ? "Physical Goods Return"
                : "Price Adjustment"}
            </span>
            {receiptStatusBadge}
          </div>
        </ErpDetailField>

        <ErpDetailField
          icon={FileText}
          label="Credit Reason"
          fullWidth
          muted={!creditNote.reason?.trim()}
        >
          <p className="max-w-[70ch] text-[13.5px] leading-relaxed">
            {creditNote.reason?.trim() || "Not specified"}
          </p>
        </ErpDetailField>
      </ErpDetailFieldGrid>
    </section>
  );
}
