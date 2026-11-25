"use client";

import type { ProductDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

export function ProductsTable({ products }: { products: ProductDto[] }) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        No products found for this branch scope yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
          <tr>
            <th className="px-4 py-3">SKU &amp; Product</th>
            <th className="px-4 py-3">UoM</th>
            <th className="px-4 py-3">Branch Stock</th>
            <th className="px-4 py-3 text-right">Avg Cost (PSAK 202)</th>
            <th className="px-4 py-3 text-right">Sell Price</th>
            <th className="px-4 py-3">Rack / Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {products.map((product) => {
            const stock = product.stocks[0];
            return (
              <tr key={product.id} className="hover:bg-surface-2/40">
                <td className="px-4 py-3">
                  <p className="font-mono text-[11px] font-semibold text-accent">{product.sku}</p>
                  <p className="font-medium text-ink">{product.name}</p>
                  {product.barcode ? (
                    <p className="font-mono text-[10px] text-muted">Barcode: {product.barcode}</p>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <span className="font-medium text-ink">{product.base_uom}</span>
                  {product.uoms.length > 0 ? (
                    <div className="mt-1 space-y-0.5 text-[10.5px] text-muted">
                      {product.uoms.map((u) => (
                        <p key={u.id}>
                          1 {u.uom_name} = {u.conversion_to_base} {product.base_uom}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </td>
                <td className="px-4 py-3 font-mono">
                  {stock ? (
                    <div className="space-y-0.5">
                      <p className="text-ink">
                        On-Hand: <span className="font-semibold">{stock.on_hand_qty}</span>
                      </p>
                      <p className="text-[10.5px] text-muted">
                        Avail: {stock.available_qty} · In-Transit: {stock.in_transit_qty}
                      </p>
                    </div>
                  ) : (
                    <span className="text-muted">0 (no branch stock)</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-mono text-ink">
                  {formatIdr(stock?.avg_unit_cost ?? 0)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-ink">
                  {formatIdr(stock?.branch_sell_price_override ?? product.default_sell_price)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {stock?.rack_location ? (
                      <span className="rounded bg-bg px-2 py-0.5 font-mono text-[10.5px] text-muted">
                        {stock.rack_location}
                      </span>
                    ) : null}
                    {stock?.is_low_stock ? (
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-danger-ink">
                        Low Stock
                      </span>
                    ) : (
                      <span className="rounded-full bg-tint-mint px-2 py-0.5 font-mono text-[10px] text-[var(--tint-ink-mint)]">
                        Healthy
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
