"use client";

import type { PurchaseRfqDetailDto } from "@japra/api-contract";
import { Award, CheckCircle2, Edit3 } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { RfqRankedVendorsStrip } from "./RfqRankedVendorsStrip";
import { resolveVendorQuoteStatusTone } from "./rfqUtils";

interface RfqComparisonMatrixProps {
  rfq: PurchaseRfqDetailDto;
  canMutate: boolean;
  onRecordQuoteForSupplier: (supplierId: string) => void;
  onAwardSupplier: (supplierId: string) => void;
}

export function RfqComparisonMatrix({
  rfq,
  canMutate,
  onRecordQuoteForSupplier,
  onAwardSupplier,
}: RfqComparisonMatrixProps) {
  const { comparison, vendors } = rfq;

  return (
    <section aria-labelledby="rfq-comparison-matrix-heading" className="border-t border-line py-7">
      <ErpSectionHeader
        id="rfq-comparison-matrix-heading"
        title="Side-by-Side Vendor Quote Comparison"
        description={
          <>
            {comparison.quoted_vendor_count} of {comparison.invited_vendor_count} invited
            vendors quoted
            {comparison.best_lead_time_days !== null
              ? ` · Fastest lead time: ${comparison.best_lead_time_days} day(s)`
              : ""}
          </>
        }
        className="mb-4"
      />

      <RfqRankedVendorsStrip
        rankedVendors={comparison.ranked_vendors}
        lowestTotalVendorId={comparison.lowest_total_vendor_id}
        bestLeadTimeDays={comparison.best_lead_time_days}
      />

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line bg-bg/60 text-[11px] text-muted">
            <tr>
              <th className="px-3 py-2.5 font-medium">Item / Qty</th>
              <th className="px-3 py-2.5 text-right font-medium">Target</th>
              {vendors.map((v) => (
                <th key={v.id} className="min-w-[160px] px-3 py-2.5 font-medium">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-ink">{v.supplier_name}</span>
                    <ErpStatusBadge tone={resolveVendorQuoteStatusTone(v.quote_status)}>
                      {formatEnumLabel(v.quote_status)}
                    </ErpStatusBadge>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {comparison.lines.map((line) => (
              <tr key={line.rfq_line_id}>
                <td className="px-3 py-2.5 align-top">
                  <p className="font-medium text-ink">{line.product_name}</p>
                  <p className="font-mono text-[11px] text-muted">
                    {line.sku} · Qty {line.qty_requested} {line.base_uom ?? ""}
                  </p>
                </td>
                <td className="px-3 py-2.5 text-right align-top font-mono text-muted">
                  {line.target_unit_price !== null ? formatIdr(line.target_unit_price) : "—"}
                </td>
                {vendors.map((v) => {
                  const offer = line.vendor_offers.find((o) => o.rfq_vendor_id === v.id);
                  const isLowestUnit =
                    offer?.quoted_unit_price !== null &&
                    line.lowest_vendor_id === v.id;
                  return (
                    <td
                      key={v.id}
                      className={cn(
                        "px-3 py-2.5 align-top",
                        isLowestUnit && "bg-[var(--tint-bg-mint)]/35",
                      )}
                    >
                      {offer && offer.quoted_unit_price !== null ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-ink">
                              {formatIdr(offer.quoted_unit_price)}
                            </span>
                            {isLowestUnit ? (
                              <ErpStatusBadge
                                tone="mint"
                                shape="rounded"
                                className="inline-flex items-center gap-0.5 px-1 py-0.5 text-[10px]"
                              >
                                <CheckCircle2 className="size-2.5" aria-hidden />
                                Lowest
                              </ErpStatusBadge>
                            ) : null}
                          </div>
                          <p className="font-mono text-[11px] text-muted">
                            Sub: {formatIdr(offer.quoted_line_total ?? 0)}
                          </p>
                          {offer.variance_vs_target !== null ? (
                            <p
                              className={cn(
                                "font-mono text-[10px]",
                                offer.variance_vs_target <= 0
                                  ? "text-[var(--tint-ink-mint)]"
                                  : "text-danger-ink",
                              )}
                            >
                              {offer.variance_vs_target > 0 ? "+" : ""}
                              {formatIdr(offer.variance_vs_target)} vs target
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-muted">
                          {v.quote_status === "DECLINED" ? "Declined" : "Pending"}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-line bg-bg/50 text-xs">
            <tr>
              <td colSpan={2} className="px-3 py-3 font-semibold text-ink">
                Total Offer & Actions
              </td>
              {vendors.map((v) => (
                <td key={v.id} className="px-3 py-3 align-top">
                  <p className="font-mono font-semibold text-ink">
                    {v.quoted_total !== null ? formatIdr(v.quoted_total) : "—"}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted">
                    Lead time: {v.lead_time_days !== null ? `${v.lead_time_days}d` : "—"}
                  </p>
                  {canMutate ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {rfq.can_record_quote ? (
                        <ErpButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          rounded="lg"
                          onClick={() => onRecordQuoteForSupplier(v.supplier_id)}
                          className="h-7 gap-1 px-2 text-[11px]"
                        >
                          <Edit3 className="size-3" aria-hidden />
                          <span>{v.quote_status === "QUOTED" ? "Edit" : "Quote"}</span>
                        </ErpButton>
                      ) : null}
                      {rfq.can_award && v.quote_status === "QUOTED" ? (
                        <ErpButton
                          type="button"
                          variant="primary"
                          size="sm"
                          rounded="lg"
                          onClick={() => onAwardSupplier(v.supplier_id)}
                          className="h-7 gap-1 px-2 text-[11px]"
                        >
                          <Award className="size-3" aria-hidden />
                          <span>Award</span>
                        </ErpButton>
                      ) : null}
                    </div>
                  ) : null}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
