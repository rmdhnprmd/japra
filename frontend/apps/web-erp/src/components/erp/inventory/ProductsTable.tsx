"use client";

import type { ProductDto } from "@japra/api-contract";
import { CategoryPresetIcon, ProductThumbnail } from "@japra/ui/product";
import { Pencil } from "lucide-react";
import { formatIdr } from "@/lib/workspace/formatters";
import { summarizeProductStock } from "./productStockUtils";

export function ProductsTable({
  products,
  isFiltered = false,
  canEdit = false,
  onEdit,
}: {
  products: ProductDto[];
  isFiltered?: boolean;
  canEdit?: boolean;
  onEdit?: (product: ProductDto) => void;
}) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        {isFiltered
          ? "No products match the current filter."
          : "No products found for this branch scope yet."}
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
            {canEdit ? <th className="px-4 py-3 text-right">Actions</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {products.map((product) => {
            const summary = summarizeProductStock(product);
            return (
              <tr key={product.id} className="hover:bg-surface-2/40">
                <td className="px-4 py-3">
                  <div className="flex items-start gap-3">
                    <div className="size-10 shrink-0 overflow-hidden rounded-xl border border-line">
                      <ProductThumbnail
                        imageDataUrl={product.image_data_url}
                        iconKey={product.category_icon_key}
                        name={product.name}
                        size="thumb"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-mono text-[11px] font-semibold text-accent">
                          {product.sku}
                        </p>
                        {product.category_name ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-2 py-0.5 text-[10px] font-medium text-ink">
                            <CategoryPresetIcon
                              iconKey={product.category_icon_key}
                              className="size-2.5"
                            />
                            <span>{product.category_name}</span>
                          </span>
                        ) : null}
                      </div>
                      <p className="font-medium text-ink">{product.name}</p>
                      {product.short_description ? (
                        <p className="mt-0.5 line-clamp-1 max-w-xs text-[11px] text-muted">
                          {product.short_description}
                        </p>
                      ) : product.barcode ? (
                        <p className="font-mono text-[10px] text-muted">
                          Barcode: {product.barcode}
                        </p>
                      ) : null}
                    </div>
                  </div>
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
                  {!product.is_stock_tracked ? (
                    <span className="text-muted">Non-stock item</span>
                  ) : summary.hasBranchStock ? (
                    <div className="space-y-0.5">
                      <p className="text-ink">
                        On-Hand: <span className="font-semibold">{summary.onHandQty}</span>
                      </p>
                      <p className="text-[10.5px] text-muted">
                        Avail: {summary.availableQty} · In-Transit: {summary.inTransitQty}
                      </p>
                      {summary.branchCount > 1 ? (
                        <p className="text-[10px] text-muted">
                          Total across {summary.branchCount} branches
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-muted">0 (no branch stock)</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-mono text-ink">
                  {formatIdr(summary.avgUnitCost)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-ink">
                  {formatIdr(summary.displaySellPrice)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {summary.rackLocations.map((rack) => (
                      <span
                        key={rack}
                        className="rounded bg-bg px-2 py-0.5 font-mono text-[10.5px] text-muted"
                      >
                        {rack}
                      </span>
                    ))}
                    {!product.is_stock_tracked ? (
                      <span className="rounded-full border border-line bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">
                        Non-Stock
                      </span>
                    ) : summary.isOutOfStock ? (
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-danger-ink">
                        Out of Stock
                      </span>
                    ) : summary.isLowStock ? (
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-danger-ink">
                        Low Stock
                      </span>
                    ) : (
                      <span className="rounded-full bg-tint-mint px-2 py-0.5 font-mono text-[10px] text-[var(--tint-ink-mint)]">
                        Healthy
                      </span>
                    )}
                    {summary.hasInTransit ? (
                      <span className="rounded-full bg-tint-sky px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--tint-ink-sky)]">
                        In Transit
                      </span>
                    ) : null}
                  </div>
                </td>
                {canEdit ? (
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onEdit?.(product)}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-3 py-1 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2"
                    >
                      <Pencil className="size-3" aria-hidden />
                      <span>Edit</span>
                    </button>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
