"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import { Check, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { Spinner } from "@/components/shared/Spinner";
import { summarizeCreditNoteReturn } from "./deliveryOrderUtils";

const DEFAULT_VISIBLE_RETURN_COUNT = 3;

interface PendingReturnReceiptsCardProps {
  notes: CreditNoteDto[];
  submitting: boolean;
  onReceiveReturn: (creditNoteId: string) => Promise<void>;
}

/**
 * Quiet action queue for approved sales returns awaiting physical warehouse stock receipt.
 */
export function PendingReturnReceiptsCard({
  notes,
  submitting,
  onReceiveReturn,
}: PendingReturnReceiptsCardProps) {
  const [receivingId, setReceivingId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  if (notes.length === 0) return null;

  const hasOverflow = notes.length > DEFAULT_VISIBLE_RETURN_COUNT;
  const visibleNotes =
    hasOverflow && !showAll ? notes.slice(0, DEFAULT_VISIBLE_RETURN_COUNT) : notes;

  async function handleConfirm(creditNoteId: string) {
    setReceivingId(creditNoteId);
    try {
      await onReceiveReturn(creditNoteId);
    } finally {
      setReceivingId(null);
    }
  }

  return (
    <section
      aria-label="Pending sales return receipts"
      className="overflow-hidden rounded-2xl border border-line bg-surface-2/35"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <RotateCcw className="size-3.5 shrink-0 text-accent" aria-hidden />
          <h2 className="text-xs font-semibold tracking-tight text-ink">
            Pending Return Receipts
          </h2>
          <ErpStatusBadge tone="lavender" mono={false} className="px-2 text-[10px]">
            {notes.length} awaiting
          </ErpStatusBadge>
        </div>
        <p className="hidden text-[11px] text-muted sm:block">
          Confirming restores warehouse stock &amp; posts Inventory/COGS GL
        </p>
      </div>

      <div className="divide-y divide-line/60">
        {visibleNotes.map((cn) => {
          const summary = summarizeCreditNoteReturn(cn);
          const customerPicName = cn.customer_pic_name?.trim() || null;
          const isThisRowReceiving = receivingId === cn.id;

          return (
            <div
              key={cn.id}
              className="flex flex-col gap-2.5 px-4 py-3 transition-colors hover:bg-surface-2/60 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <Link
                    href={`/sales/credit-notes/${cn.id}`}
                    className="font-mono font-semibold text-accent hover:underline"
                  >
                    {cn.cn_number}
                  </Link>
                  <span aria-hidden className="text-line-strong">
                    ·
                  </span>
                  <span className="truncate font-medium text-ink">
                    {cn.customer_name ?? "Customer"}
                  </span>
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                  {cn.sales_invoice_id ? (
                    <Link
                      href={`/sales/invoices/${cn.sales_invoice_id}`}
                      className="font-mono hover:text-ink hover:underline"
                    >
                      Invoice {cn.invoice_number ?? "—"}
                    </Link>
                  ) : (
                    <span className="font-mono">Invoice {cn.invoice_number ?? "—"}</span>
                  )}
                  {summary.itemCount > 0 ? (
                    <span className="tabular-nums">
                      · {summary.itemCount} {summary.itemCount === 1 ? "item" : "items"} (
                      {summary.totalQty} qty)
                    </span>
                  ) : null}
                  {customerPicName ? <span>· PIC: {customerPicName}</span> : null}
                </div>
              </div>

              <div className="shrink-0">
                <ErpButton
                  type="button"
                  variant="surface"
                  size="sm"
                  rounded="lg"
                  disabled={submitting || receivingId !== null}
                  onClick={() => void handleConfirm(cn.id)}
                  className="w-full justify-center border-line-strong/80 bg-surface text-ink hover:border-accent/50 hover:bg-accent/10 hover:text-accent sm:w-auto"
                >
                  {isThisRowReceiving ? (
                    <>
                      <Spinner className="size-3.5" aria-hidden />
                      <span>Confirming...</span>
                    </>
                  ) : (
                    <>
                      <Check className="size-3.5" aria-hidden />
                      <span>Confirm Receipt</span>
                    </>
                  )}
                </ErpButton>
              </div>
            </div>
          );
        })}
      </div>

      {hasOverflow ? (
        <div className="border-t border-line/60 px-4 py-2 text-center">
          <ErpButton
            variant="ghost"
            size="xs"
            onClick={() => setShowAll((prev) => !prev)}
            className="h-auto px-2 py-0.5 text-[11px] font-medium text-muted hover:bg-transparent hover:text-ink"
          >
            {showAll ? "Show fewer" : `Show all ${notes.length} pending returns`}
          </ErpButton>
        </div>
      ) : null}
    </section>
  );
}
