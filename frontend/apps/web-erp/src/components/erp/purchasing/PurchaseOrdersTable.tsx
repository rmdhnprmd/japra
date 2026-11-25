"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface PurchaseOrdersTableProps {
  orders: PurchaseOrderDto[];
  canSubmit: boolean;
  submitting: boolean;
  onSubmitPo: (poId: string) => Promise<void>;
}

export function PurchaseOrdersTable({
  orders,
  canSubmit,
  submitting,
  onSubmitPo,
}: PurchaseOrdersTableProps) {
  if (orders.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        No Purchase Orders found in this scope.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((po) => (
        <div key={po.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold text-accent">{po.po_number}</p>
              <p className="text-xs font-medium text-ink">
                {po.supplier_name ?? "Supplier"} · {po.branch_name ?? "Branch"}
              </p>
              <p className="text-[11px] text-muted">
                Created {formatDateTimeId(po.created_at)} by {po.created_by_name ?? "Staff"}
                {po.approved_by_name ? ` · Approved by ${po.approved_by_name}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="font-mono text-xs font-semibold text-ink">{formatIdr(po.total_amount)}</p>
                <span className="inline-block rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                  {po.status}
                </span>
              </div>
              {canSubmit && po.status === "DRAFT" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onSubmitPo(po.id)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50"
                >
                  Submit for Approval
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-3 space-y-1 text-xs">
            {po.lines.map((line) => (
              <div key={line.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg/60 px-3 py-1.5">
                <span>
                  <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                </span>
                <span className="font-mono text-[11px] text-muted">
                  Ordered: {line.ordered_qty} {line.uom_name} · Received: {line.received_qty} ·{" "}
                  {formatIdr(line.unit_price)}/unit · Total: {formatIdr(line.line_total)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
