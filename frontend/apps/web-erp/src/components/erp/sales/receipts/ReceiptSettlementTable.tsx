"use client";

import type { CustomerReceiptContextOpenInvoiceDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import Link from "next/link";
import {
  ErpAffixedInput,
  ErpButton,
  ErpCheckbox,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateId } from "@/lib/workspace/formatters";

interface ReceiptSettlementTableProps {
  openInvoices: CustomerReceiptContextOpenInvoiceDto[];
  allocationsMap: Record<string, string>;
  receivedAmount: number;
  allocatedTotal: number;
  unallocatedAmount: number;
  allocationExceedsReceipt: boolean;
  onToggleInvoice: (
    invoice: CustomerReceiptContextOpenInvoiceDto,
    checked: boolean,
  ) => void;
  onSetInvoiceAmount: (invoiceId: string, raw: string) => void;
  onFillInvoiceFull: (invoice: CustomerReceiptContextOpenInvoiceDto) => void;
  disabled?: boolean;
}

export function ReceiptSettlementTable({
  openInvoices,
  allocationsMap,
  receivedAmount,
  allocatedTotal,
  unallocatedAmount,
  allocationExceedsReceipt,
  onToggleInvoice,
  onSetInvoiceAmount,
  onFillInvoiceFull,
  disabled = false,
}: ReceiptSettlementTableProps) {
  const isFullyMatched =
    receivedAmount > 0 &&
    !allocationExceedsReceipt &&
    Math.abs(receivedAmount - allocatedTotal) <= 0.0001;

  return (
    <div className="space-y-4">
      {receivedAmount > 0 ? (
        <div className="space-y-2 rounded-xl border border-line bg-bg/45 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <span className="text-muted">
              Allocated{" "}
              <span className="font-mono font-semibold text-ink tabular-nums">
                {formatIdr(allocatedTotal)}
              </span>{" "}
              of{" "}
              <span className="font-mono font-medium text-ink tabular-nums">
                {formatIdr(receivedAmount)}
              </span>
            </span>
            <span
              className={cn(
                "font-mono text-[11px] font-medium tabular-nums",
                allocationExceedsReceipt
                  ? "text-danger-ink"
                  : isFullyMatched
                    ? "text-[var(--tint-ink-mint)]"
                    : "text-warning-ink",
              )}
            >
              {allocationExceedsReceipt
                ? `Over by ${formatIdr(allocatedTotal - receivedAmount)}`
                : isFullyMatched
                  ? "100% matched"
                  : `${formatIdr(unallocatedAmount)} unallocated (2115)`}
            </span>
          </div>
          <ErpProgressBar
            value={allocatedTotal}
            max={receivedAmount}
            height="xs"
            trackTone="surface"
            tone={
              allocationExceedsReceipt
                ? "danger"
                : isFullyMatched
                  ? "positive"
                  : "accent"
            }
          />
        </div>
      ) : null}

      <ErpTableShell
        pagination={null}
        className="rounded-xl border-line/80"
        head={
          <tr>
            <th className="w-10 px-3 py-2.5" />
            <th className="px-3 py-2.5">Invoice</th>
            <th className="px-3 py-2.5">Due Date</th>
            <th className="px-3 py-2.5 text-right">Open AR</th>
            <th className="px-3 py-2.5 text-right">Allocate Amount</th>
            <th className="w-16 px-3 py-2.5 text-right" />
          </tr>
        }
      >
        {openInvoices.map((inv) => {
          const currentVal = allocationsMap[inv.id] ?? "";
          const numericVal = Number(currentVal) || 0;
          const checked = numericVal > 0;
          const exceedsInv = numericVal > inv.remaining_balance + 0.0001;

          return (
            <tr
              key={inv.id}
              className={cn(
                "transition-colors hover:bg-surface-2/30",
                checked && "bg-accent/[0.03]",
              )}
            >
              <td className="px-3 py-2.5">
                <ErpCheckbox
                  aria-label={`Select invoice ${inv.invoice_number}`}
                  checked={checked}
                  disabled={disabled}
                  onChange={(e) => onToggleInvoice(inv, e.target.checked)}
                />
              </td>
              <td className="px-3 py-2.5">
                <Link
                  href={`/sales/invoices/${inv.id}`}
                  target="_blank"
                  className="font-mono font-semibold text-accent hover:underline"
                >
                  {inv.invoice_number}
                </Link>
                {inv.so_number ? (
                  <p className="mt-0.5 font-mono text-[11px] text-muted">
                    {inv.so_number}
                  </p>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-muted tabular-nums">
                {formatDateId(inv.due_date)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-ink tabular-nums">
                {formatIdr(inv.remaining_balance)}
              </td>
              <td className="w-44 px-3 py-2">
                <ErpAffixedInput
                  prefix="Rp"
                  type="number"
                  step="any"
                  min="0"
                  max={inv.remaining_balance}
                  value={currentVal}
                  disabled={disabled}
                  placeholder="0"
                  aria-label={`Allocate amount for ${inv.invoice_number}`}
                  containerClassName={cn(
                    "h-8",
                    exceedsInv && "border-danger",
                  )}
                  className={cn("text-xs", exceedsInv && "text-danger")}
                  onChange={(e) => onSetInvoiceAmount(inv.id, e.target.value)}
                />
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                <ErpButton
                  type="button"
                  variant="surface"
                  size="xs"
                  disabled={disabled}
                  onClick={() => onFillInvoiceFull(inv)}
                  className="font-medium"
                >
                  Full
                </ErpButton>
              </td>
            </tr>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
