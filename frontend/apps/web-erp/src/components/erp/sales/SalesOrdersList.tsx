"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface SalesOrdersListProps {
  orders: SalesOrderDto[];
  canMutate: boolean;
  submitting: boolean;
  overridePendingSoId: string | null;
  onSubmitOrder: (soId: string, escalateOverride?: boolean) => Promise<void>;
}

export function SalesOrdersList({
  orders,
  canMutate,
  submitting,
  overridePendingSoId,
  onSubmitOrder,
}: SalesOrdersListProps) {
  if (orders.length === 0) {
    return <ErpStatusBox message="No Sales Orders found." />;
  }

  return (
    <div className="space-y-3">
      {orders.map((so) => (
        <div key={so.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold text-accent">{so.so_number}</p>
              <p className="text-xs font-medium text-ink">
                {so.customer_name} · {so.payment_terms_type}{" "}
                {so.has_special_discount ? "· Special Discount" : ""} · {so.branch_name}
              </p>
              <p className="text-[11px] text-muted">
                Created {formatDateTimeId(so.created_at)} by {so.created_by_name ?? "Staff"}
                {so.approved_by_name ? ` · Approved by ${so.approved_by_name}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-right">
                <p className="font-mono text-xs font-semibold text-ink">
                  {formatIdr(so.total_amount)}
                </p>
                <span className="inline-block rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                  {so.status}
                </span>
              </div>
              {canMutate && so.status === "DRAFT" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onSubmitOrder(so.id, false)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50"
                >
                  Submit Order
                </button>
              ) : null}
              {canMutate && so.status === "DRAFT" && overridePendingSoId === so.id ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onSubmitOrder(so.id, true)}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-800"
                >
                  Escalate Credit Override
                </button>
              ) : null}
            </div>
          </div>
          <div className="mt-2 space-y-1 text-xs">
            {so.lines.map((line) => (
              <div
                key={line.id}
                className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/60 px-3 py-1.5"
              >
                <span>
                  <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                </span>
                <span className="font-mono text-[11px] text-muted">
                  Ordered: {line.ordered_qty} · Delivered: {line.delivered_qty} ·{" "}
                  {formatIdr(line.line_total)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
