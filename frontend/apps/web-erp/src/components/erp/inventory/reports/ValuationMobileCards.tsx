"use client";

import type { InventoryValuationReportDto } from "@japra/api-contract";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";

export function ValuationMobileCards({
  rows,
}: {
  rows: InventoryValuationReportDto["data"];
}) {
  return (
    <div className="space-y-3 lg:hidden">
      {rows.map((row) => (
        <div
          key={`${row.branch_id}:${row.product_id}`}
          className="space-y-2.5 rounded-2xl border border-line bg-surface p-3.5 shadow-xs"
        >
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-ink">
              {row.product_name}
            </div>
            <div className="font-mono text-[11px] text-muted">
              {row.sku} ({row.base_uom ?? "PCS"})
            </div>
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            <span>Branch: {row.branch_name ?? "—"}</span>
            <span>Category: {row.category_name ?? "Uncategorized"}</span>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl bg-bg/50 p-2.5 text-xs">
            <div>
              <div className="text-[11px] text-muted">Qty</div>
              <div className="font-mono font-medium tabular-nums text-ink">
                {formatGroupedNumber(row.qty_on_hand)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted">Avg Cost</div>
              <div className="font-mono tabular-nums text-muted">
                {formatIdr(row.avg_unit_cost)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-muted">Total Value</div>
              <div className="font-mono font-semibold tabular-nums text-ink">
                {formatIdr(row.total_value)}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
