"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface CreditNoteSelectedInvoiceSummaryProps {
  invoice: SalesInvoiceDto;
  draftTotal: number;
}

/**
 * Flush architectural preview strip for the selected creditable Sales Invoice
 * and creditable balance guard notice.
 */
export function CreditNoteSelectedInvoiceSummary({
  invoice,
  draftTotal,
}: CreditNoteSelectedInvoiceSummaryProps) {
  const customerName = invoice.customer_name ?? "Customer";
  const creditableBalance =
    invoice.creditable_balance ?? invoice.remaining_balance;
  const exceedsCreditableBalance = draftTotal > creditableBalance;

  return (
    <div className="sm:col-span-2 border-y border-line/70 bg-bg/35 px-4 py-3 text-xs">
      <div className="flex items-start gap-3">
        <ErpUserAvatar
          src={invoice.customer_avatar_data_url}
          name={customerName}
          size="md"
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="font-mono text-[11.5px] font-semibold text-accent">
                {invoice.invoice_number}
              </span>
              <span className="truncate font-semibold text-ink">
                {customerName}
              </span>
            </div>
            <ErpStatusBadge tone="surface">
              {formatEnumLabel(invoice.status)}
            </ErpStatusBadge>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
            <span>
              Invoice Total{" "}
              <span className="font-mono font-medium text-ink tabular-nums">
                {formatIdr(invoice.total_amount)}
              </span>
            </span>
            <span>
              Credited{" "}
              <span className="font-mono font-medium text-ink tabular-nums">
                {formatIdr(invoice.credited_amount)}
              </span>
            </span>
            <span>
              Creditable Balance{" "}
              <span
                className={cn(
                  "font-mono font-semibold tabular-nums",
                  exceedsCreditableBalance ? "text-warning-ink" : "text-ink",
                )}
              >
                {formatIdr(creditableBalance)}
              </span>
            </span>
          </div>
        </div>
      </div>

      {exceedsCreditableBalance ? (
        <ErpCallout tone="warning" size="sm" className="mt-2.5">
          Credit note total ({formatIdr(draftTotal)}) exceeds invoice creditable
          balance ({formatIdr(creditableBalance)}).
        </ErpCallout>
      ) : null}
    </div>
  );
}
