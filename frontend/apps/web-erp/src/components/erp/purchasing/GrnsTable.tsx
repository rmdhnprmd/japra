"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

export function GrnsTable({ grns }: { grns: GoodsReceivedNoteDto[] }) {
  if (grns.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        No Goods Received Notes recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {grns.map((grn) => (
        <div key={grn.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold text-accent">
                {grn.grn_number} · PO {grn.po_number ?? "—"}
              </p>
              <p className="text-xs text-ink">
                {grn.supplier_name ?? "Supplier"} · Received by {grn.received_by_name ?? "Warehouse"} on{" "}
                {formatDateTimeId(grn.received_at)}
              </p>
              {grn.vendor_delivery_no ? (
                <p className="font-mono text-[10.5px] text-muted">Surat Jalan: {grn.vendor_delivery_no}</p>
              ) : null}
            </div>
            <span className="rounded-full bg-tint-mint px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--tint-ink-mint)]">
              {grn.status}
            </span>
          </div>
          <div className="mt-3 space-y-1 text-xs">
            {grn.lines.map((line) => (
              <div key={line.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg/60 px-3 py-1.5">
                <span>
                  <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                </span>
                <span className="font-mono text-[11px] text-muted">
                  Good: {line.received_qty} · Damaged/RTV: {line.damaged_qty} · Cost: {formatIdr(line.unit_cost)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
