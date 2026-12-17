"use client";

import type { StockAgingReportDto } from "@japra/api-contract";
import { ErpMetricsGridStrip } from "@/components/erp/shared/ui/ErpMetricsGridStrip";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import {
  formatDateId,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import { StockAgingMobileCards } from "./StockAgingMobileCards";

export function StockAgingReportSection({
  report,
  bucketFilter,
  onSelectBucket,
}: {
  report: StockAgingReportDto | null;
  bucketFilter: string;
  onSelectBucket: (bucket: string) => void;
}) {
  if (!report) {
    return <ErpStatusBox message="Loading stock aging report..." />;
  }

  return (
    <div className="space-y-4">
      <ErpMetricsGridStrip
        ariaLabel="Stock aging buckets"
        items={report.buckets.map((bucket) => ({
          label: `${bucket.label} (${bucket.sku_count} SKUs)`,
          value: formatIdr(bucket.total_value),
          tone:
            bucket.key === "over_90" && bucket.sku_count > 0
              ? "danger"
              : bucket.key === "61_90" && bucket.sku_count > 0
                ? "warning"
                : "default",
        }))}
      />

      <div className="flex flex-wrap gap-2">
        {[
          { key: "ALL", label: "All Ages" },
          ...report.buckets.map((b) => ({
            key: b.key,
            label: `${b.label} (${b.sku_count})`,
          })),
        ].map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => onSelectBucket(chip.key)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              bucketFilter === chip.key
                ? "border-accent bg-accent/10 text-accent"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {report.data.length === 0 ? (
        <ErpStatusBox message="No positive-stock items in this aging bucket." />
      ) : (
        <>
          <StockAgingMobileCards rows={report.data} />
          <ErpTableShell
            className="hidden lg:block"
            minWidthClassName="min-w-[820px]"
            head={
              <tr>
                <th className="px-4 py-3">Product & Branch</th>
                <th className="px-3 py-3 text-right">Qty On Hand</th>
                <th className="px-3 py-3 text-right">Stock Value</th>
                <th className="px-3 py-3">Last Inbound</th>
                <th className="px-3 py-3">Last Outbound</th>
                <th className="px-3 py-3 text-right">Age (Days)</th>
                <th className="px-4 py-3">Bucket</th>
              </tr>
            }
          >
            {report.data.map((row) => (
              <tr
                key={`${row.branch_id}:${row.product_id}`}
                className="transition-colors hover:bg-bg/40"
              >
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">{row.product_name}</div>
                  <div className="font-mono text-[11px] text-muted">
                    {row.sku} · {row.branch_name ?? "Branch"}
                  </div>
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                  {formatGroupedNumber(row.qty_on_hand)} {row.base_uom ?? "PCS"}
                </td>
                <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatIdr(row.total_value)}
                </td>
                <td className="px-3 py-3 text-muted">
                  {formatDateId(row.last_inbound_at, "—")}
                </td>
                <td className="px-3 py-3 text-muted">
                  {formatDateId(row.last_outbound_at, "Never")}
                </td>
                <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {row.age_days}d
                </td>
                <td className="px-4 py-3">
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
                </td>
              </tr>
            ))}
          </ErpTableShell>
        </>
      )}
    </div>
  );
}
