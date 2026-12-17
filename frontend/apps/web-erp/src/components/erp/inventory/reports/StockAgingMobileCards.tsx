"use client";

import type { StockAgingReportDto } from "@japra/api-contract";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatDateId,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";

export function StockAgingMobileCards({
  rows,
}: {
  rows: StockAgingReportDto["data"];
}) {
  return (
    <div className="space-y-3 lg:hidden">
      {rows.map((row) => (
        <div
          key={`${row.branch_id}:${row.product_id}`}
          className="space-y-2.5 rounded-2xl border border-line bg-surface p-3.5 shadow-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-ink">
                {row.product_name}
              </div>
              <div className="font-mono text-[11px] text-muted">
                {row.sku} · {row.branch_name ?? "Branch"}
              </div>
            </div>
            <ErpStatusBadge
              tone={
                row.bucket === "over_90"
                  ? "danger"
                  : row.bucket === "61_90"
                    ? "warning"
                    : "neutral"
              }
              mono={false}
            >
              {row.bucket_label}
            </ErpStatusBadge>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-bg/50 p-2.5 text-xs">
            <div>
              <div className="text-[11px] text-muted">Qty On Hand</div>
              <div className="font-mono font-medium tabular-nums text-ink">
                {formatGroupedNumber(row.qty_on_hand)} {row.base_uom ?? "PCS"}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted">Stock Value</div>
              <div className="font-mono font-semibold tabular-nums text-ink">
                {formatIdr(row.total_value)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted">Last Inbound</div>
              <div className="text-ink">
                {formatDateId(row.last_inbound_at, "—")}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted">Last Outbound</div>
              <div className="text-ink">
                {formatDateId(row.last_outbound_at, "Never")}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-muted">Age</span>
            <span className="font-mono font-semibold tabular-nums text-ink">
              {row.age_days}d
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
