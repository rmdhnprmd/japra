"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import { ErpRowActionMenu } from "@/components/erp/shared/ErpRowActionMenu";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface GrnsTableProps {
  grns: GoodsReceivedNoteDto[];
  isFiltered?: boolean;
  canMutate?: boolean;
  submitting?: boolean;
  onReverseGrn?: (grn: GoodsReceivedNoteDto) => void;
}

export function GrnsTable({
  grns,
  isFiltered = false,
  canMutate = false,
  submitting = false,
  onReverseGrn,
}: GrnsTableProps) {
  if (grns.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        {isFiltered
          ? "No Goods Received Notes match the current filter."
          : "No Goods Received Notes recorded yet."}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {grns.map((grn) => {
        const isReversed = grn.status === "REVERSED";
        const badgeClass = isReversed
          ? "border border-danger-border bg-danger-soft text-danger-ink"
          : "bg-tint-mint text-[var(--tint-ink-mint)]";

        return (
          <div key={grn.id} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-semibold text-accent">
                  {grn.grn_number} · PO {grn.po_number ?? "—"}
                </p>
                <p className="text-xs text-ink">
                  {grn.supplier_name ?? "Supplier"} · Received by{" "}
                  {grn.received_by_name ?? "Warehouse"} on {formatDateTimeId(grn.received_at)}
                </p>
                {grn.vendor_delivery_no ? (
                  <p className="font-mono text-[10.5px] text-muted">
                    Surat Jalan: {grn.vendor_delivery_no}
                  </p>
                ) : null}
                {isReversed ? (
                  <p className="mt-1 text-[11px] text-danger-ink">
                    Reversed by {grn.reversed_by_name ?? "Staff"} on{" "}
                    {formatDateTimeId(grn.reversed_at ?? null)}
                    {grn.reversal_reason ? ` — Reason: ${grn.reversal_reason}` : ""}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${badgeClass}`}>
                  {grn.status}
                </span>
                {canMutate && grn.status === "POSTED" && onReverseGrn ? (
                  <ErpRowActionMenu
                    ariaLabel={`Actions for GRN ${grn.grn_number}`}
                    title="GRN actions"
                    disabled={submitting}
                    items={[
                      {
                        id: "reverse",
                        label: "Reverse GRN",
                        icon: RotateCcw,
                        tone: "danger",
                        onSelect: () => onReverseGrn(grn),
                      },
                    ]}
                  />
                ) : null}
              </div>
            </div>
            <div className="mt-3 space-y-1 text-xs">
              {grn.lines.map((line) => (
                <div
                  key={line.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg/60 px-3 py-1.5"
                >
                  <span>
                    <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                  </span>
                  <span className="font-mono text-[11px] text-muted">
                    Good: {line.received_qty} · Damaged/RTV: {line.damaged_qty} · Cost:{" "}
                    {formatIdr(line.unit_cost)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
