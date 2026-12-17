"use client";

import type { InventoryValuationReportDto } from "@japra/api-contract";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { ErpMetricsGridStrip } from "@/components/erp/shared/ui/ErpMetricsGridStrip";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import { ValuationMobileCards } from "./ValuationMobileCards";

export function ValuationReportSection({
  report,
}: {
  report: InventoryValuationReportDto | null;
}) {
  if (!report) {
    return <ErpStatusBox message="Loading valuation report..." />;
  }

  const { summary, data } = report;

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs",
          summary.is_reconciled
            ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300"
            : "border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-300",
        )}
      >
        <div className="flex items-center gap-2 font-medium">
          {summary.is_reconciled ? (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
          )}
          <span>
            {summary.is_reconciled
              ? `Reconciled with GL COA 1130 (Inventory) as of ${report.as_of_date}`
              : `Subledger vs GL COA 1130 variance detected: ${formatIdr(summary.variance)}`}
          </span>
        </div>
        <div className="font-mono tabular-nums">
          Subledger {formatIdr(summary.subledger_total)} · GL{" "}
          {formatIdr(summary.gl_inventory_balance)}
        </div>
      </div>

      <ErpMetricsGridStrip
        ariaLabel="Inventory valuation summary"
        items={[
          {
            label: "Subledger Valuation",
            value: formatIdr(summary.subledger_total),
          },
          {
            label: "GL Balance (COA 1130)",
            value: formatIdr(summary.gl_inventory_balance),
          },
          {
            label: "Reconciliation Variance",
            value: formatIdr(summary.variance),
            tone: summary.is_reconciled ? "positive" : "warning",
          },
          {
            label: "Active Stocked SKUs",
            value: `${formatGroupedNumber(summary.positive_skus)} / ${formatGroupedNumber(summary.total_skus)}`,
          },
        ]}
      />

      {data.length === 0 ? (
        <ErpStatusBox message="No inventory balances found for this date and filter." />
      ) : (
        <>
          <ValuationMobileCards rows={data} />
          <ErpTableShell
            className="hidden lg:block"
            minWidthClassName="min-w-[760px]"
            head={
              <tr>
                <th className="px-4 py-3">Product & SKU</th>
                <th className="px-3 py-3">Branch</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3 text-right">Qty On Hand</th>
                <th className="px-3 py-3 text-right">Moving Avg Cost</th>
                <th className="px-4 py-3 text-right">Total Value</th>
              </tr>
            }
          >
            {data.map((row) => (
              <tr
                key={`${row.branch_id}:${row.product_id}`}
                className="transition-colors hover:bg-bg/40"
              >
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-ink">{row.product_name}</span>
                    {row.valuation_method ? (
                      <span className="rounded bg-bg/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">
                        {row.valuation_method}
                      </span>
                    ) : null}
                  </div>
                  <div className="font-mono text-[11px] text-muted">
                    {row.sku} ({row.base_uom ?? "PCS"})
                  </div>
                </td>
                <td className="px-3 py-3 text-ink">{row.branch_name ?? "—"}</td>
                <td className="px-3 py-3 text-muted">
                  {row.category_name ?? "Uncategorized"}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                  {formatGroupedNumber(row.qty_on_hand)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                  {formatIdr(row.avg_unit_cost)}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatIdr(row.total_value)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        </>
      )}
    </div>
  );
}
