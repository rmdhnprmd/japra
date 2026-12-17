"use client";

import type { ProductDto } from "@japra/api-contract";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr, formatQty } from "@/lib/workspace/formatters";

/**
 * Displays per-branch stock quantities, PSAK 202 moving average cost,
 * valuation, rack locations, and branch-level sell price overrides.
 */
export function ProductDetailBranchStockSection({
  product,
}: {
  product: ProductDto;
}) {
  const stocks = product.stocks;

  return (
    <section aria-labelledby="product-branch-stock-heading" className="py-7 first:pt-0 last:pb-0">
      <ErpSectionHeader
        id="product-branch-stock-heading"
        title="Branch Stock & Pricing"
        meta={`${stocks.length} branch${stocks.length === 1 ? "" : "es"}`}
        className="mb-4"
      />

      {!product.is_stock_tracked && stocks.length === 0 ? (
        <ErpCallout tone="neutral" size="sm">
          Stock levels are not tracked for this item.
        </ErpCallout>
      ) : stocks.length === 0 ? (
        <ErpCallout tone="neutral" size="sm">
          No branch stock records initialized yet for the current scope.
        </ErpCallout>
      ) : (
        <ErpTableShell
          scrollable={false}
          pagination={null}
          minWidthClassName="min-w-[720px] border-collapse"
          bodyClassName="divide-y divide-line/80 bg-surface"
          head={
            <tr>
              <th className="px-3.5 py-2.5">Branch</th>
              <th className="px-3 py-2.5 text-right">On-Hand</th>
              <th className="px-3 py-2.5 text-right">Available</th>
              <th className="px-3 py-2.5 text-right">In-Transit</th>
              <th className="px-3 py-2.5">Reorder / Rack</th>
              <th className="px-3 py-2.5 text-right">Avg Cost</th>
              <th className="px-3 py-2.5 text-right">Valuation</th>
              <th className="px-3 py-2.5 text-right">Sell Price</th>
              <th className="px-3.5 py-2.5 text-right">Status</th>
            </tr>
          }
        >
          {stocks.map((s) => {
            const valuation = Math.max(0, s.on_hand_qty) * s.avg_unit_cost;
            const effectivePrice =
              s.branch_sell_price_override ?? product.default_sell_price;
            const isOutOfStock = product.is_stock_tracked && s.on_hand_qty <= 0;

            return (
              <tr key={s.id} className="hover:bg-surface-2/40">
                <td className="px-3.5 py-3">
                  <p className="font-medium text-ink">
                    {s.branch_name ?? "Branch"}
                  </p>
                  {s.branch_code ? (
                    <p className="font-mono text-[11px] text-muted">
                      {s.branch_code}
                    </p>
                  ) : null}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatQty(s.on_hand_qty, 4)}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink">
                  <span>{formatQty(s.available_qty, 4)}</span>
                  {s.committed_qty > 0 ? (
                    <p className="text-[10.5px] text-muted">
                      Committed {formatQty(s.committed_qty, 4)}
                    </p>
                  ) : null}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-muted">
                  {formatQty(s.in_transit_qty, 4)}
                </td>

                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] text-muted">
                      Min {formatQty(s.min_reorder_level, 4)}
                    </span>
                    {s.rack_location ? (
                      <ErpStatusBadge
                        tone="neutral"
                        shape="rounded"
                        className="border-transparent px-1.5 text-[10.5px] font-normal text-muted"
                      >
                        {s.rack_location}
                      </ErpStatusBadge>
                    ) : null}
                  </div>
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink">
                  {formatIdr(s.avg_unit_cost)}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink">
                  {formatIdr(valuation)}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink">
                  <span>{formatIdr(effectivePrice)}</span>
                  {s.branch_sell_price_override !== null ? (
                    <p className="font-sans text-[10px] font-medium text-accent">
                      Override
                    </p>
                  ) : null}
                </td>

                <td className="whitespace-nowrap px-3.5 py-3 text-right">
                  {!product.is_stock_tracked ? (
                    <ErpStatusBadge
                      tone="neutral"
                      className="px-2 font-normal text-muted"
                    >
                      Non-Stock
                    </ErpStatusBadge>
                  ) : isOutOfStock ? (
                    <ErpStatusBadge tone="danger" className="px-2">
                      Out of Stock
                    </ErpStatusBadge>
                  ) : s.is_low_stock ? (
                    <ErpStatusBadge tone="danger" className="px-2">
                      Low Stock
                    </ErpStatusBadge>
                  ) : (
                    <ErpStatusBadge tone="mint" className="px-2 font-normal">
                      Healthy
                    </ErpStatusBadge>
                  )}
                </td>
              </tr>
            );
          })}
        </ErpTableShell>
      )}
    </section>
  );
}
