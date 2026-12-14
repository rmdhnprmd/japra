"use client";

import type { PurchaseRfqComparisonRankedVendorDto } from "@japra/api-contract";
import { Clock } from "lucide-react";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

export function RfqRankedVendorsStrip({
  rankedVendors,
  lowestTotalVendorId,
  bestLeadTimeDays,
}: {
  rankedVendors: PurchaseRfqComparisonRankedVendorDto[];
  lowestTotalVendorId: string | null;
  bestLeadTimeDays: number | null;
}) {
  if (rankedVendors.length === 0) return null;

  return (
    <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rankedVendors.map((rv) => {
        const isLowest = rv.rfq_vendor_id === lowestTotalVendorId;
        const isFastest =
          bestLeadTimeDays !== null && rv.lead_time_days === bestLeadTimeDays;
        return (
          <div
            key={rv.rfq_vendor_id}
            className={cn(
              "rounded-xl border p-3 text-xs",
              isLowest
                ? "border-[var(--tint-border-mint)] bg-[var(--tint-bg-mint)]/40"
                : "border-line bg-bg/40",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-[11px] font-semibold text-muted">
                  Rank #{rv.rank}
                </span>
                <p className="truncate font-semibold text-ink">{rv.supplier_name}</p>
              </div>
              <div className="flex flex-wrap gap-1">
                {isLowest ? <ErpStatusBadge tone="mint">Lowest Total</ErpStatusBadge> : null}
                {isFastest ? (
                  <ErpStatusBadge tone="sky">
                    <Clock className="mr-0.5 size-3" aria-hidden />
                    {rv.lead_time_days}d
                  </ErpStatusBadge>
                ) : null}
              </div>
            </div>
            <p className="mt-2 font-mono text-sm font-semibold text-ink">
              {formatIdr(rv.quoted_total)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-muted">
              {rv.delta_from_lowest > 0
                ? `+${formatIdr(rv.delta_from_lowest)} vs lowest`
                : "Lowest offered total"}
            </p>
          </div>
        );
      })}
    </div>
  );
}
