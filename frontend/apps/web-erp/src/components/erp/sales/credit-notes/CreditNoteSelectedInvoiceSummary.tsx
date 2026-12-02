"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface CreditNoteSelectedInvoiceSummaryProps {
  invoice: SalesInvoiceDto;
  draftTotal: number;
}

/**
 * Summary preview of the selected creditable Sales Invoice and balance guard notice.
 */
export function CreditNoteSelectedInvoiceSummary({
  invoice,
  draftTotal,
}: CreditNoteSelectedInvoiceSummaryProps) {
  const exceedsRemainingBalance = draftTotal > invoice.remaining_balance;

  return (
    <div className="rounded-xl border border-line bg-bg/60 p-3.5 text-xs sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono font-semibold text-accent">
            {invoice.invoice_number}
          </span>
          <span className="mx-2 text-muted">·</span>
          <span className="font-medium text-ink">
            {invoice.customer_name ?? "Customer"}
          </span>
        </div>
        <ErpStatusBadge tone="surface">
          {formatEnumLabel(invoice.status)}
        </ErpStatusBadge>
      </div>
      <div className="mt-2 grid gap-2 text-[11px] text-muted sm:grid-cols-3">
        <div>
          Invoice Total:{" "}
          <span className="font-mono font-medium text-ink">
            {formatIdr(invoice.total_amount)}
          </span>
        </div>
        <div>
          Credited:{" "}
          <span className="font-mono font-medium text-ink">
            {formatIdr(invoice.credited_amount)}
          </span>
        </div>
        <div>
          Remaining Balance:{" "}
          <span className="font-mono font-medium text-ink">
            {formatIdr(invoice.remaining_balance)}
          </span>
        </div>
      </div>
      {exceedsRemainingBalance ? (
        <ErpCallout tone="warning" size="sm" className="mt-2">
          Credit note total ({formatIdr(draftTotal)}) exceeds invoice remaining
          balance ({formatIdr(invoice.remaining_balance)}).
        </ErpCallout>
      ) : null}
    </div>
  );
}
