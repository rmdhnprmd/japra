"use client";

import type { ProductDto } from "@japra/api-contract";
import { CategoryPresetIcon, ProductThumbnail } from "@japra/ui/product";
import { Pencil } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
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
  return (
    <ErpTableShell
      isEmpty={products.length === 0}
      emptyMessage={
        isFiltered
          ? "No products match the current filter."
          : "No products found for this branch scope yet."
      }
      minWidthClassName="min-w-[760px]"
      head={
        <tr>
          <th className="min-w-[240px] px-4 py-3">SKU &amp; Product</th>
          <th className="px-4 py-3">UoM</th>
          <th className="px-4 py-3">Branch Stock</th>
          <th className="px-4 py-3 text-right">Avg Cost (PSAK 202)</th>
          <th className="px-4 py-3 text-right">Sell Price</th>
          <th className="px-4 py-3">Rack / Status</th>
          {canEdit ? <th className="px-4 py-3 text-right">Actions</th> : null}
        </tr>
      }
    >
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
                          <ErpStatusBadge
                            tone="surface"
                            mono={false}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap bg-bg px-2 text-[10px] font-medium"
                          >
                            <CategoryPresetIcon
                              iconKey={product.category_icon_key}
                              className="size-2.5 shrink-0"
                            />
                            <span>{product.category_name}</span>
                          </ErpStatusBadge>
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
                      <ErpStatusBadge
                        key={rack}
                        tone="neutral"
                        shape="rounded"
                        className="border-transparent px-2 text-[10.5px] font-normal text-muted"
                      >
                        {rack}
                      </ErpStatusBadge>
                    ))}
                    {!product.is_stock_tracked ? (
                      <ErpStatusBadge tone="neutral" className="px-2 font-normal text-muted">
                        Non-Stock
                      </ErpStatusBadge>
                    ) : summary.isOutOfStock ? (
                      <ErpStatusBadge tone="danger" className="px-2">
                        Out of Stock
                      </ErpStatusBadge>
                    ) : summary.isLowStock ? (
                      <ErpStatusBadge tone="danger" className="px-2">
                        Low Stock
                      </ErpStatusBadge>
                    ) : (
                      <ErpStatusBadge tone="mint" className="px-2 font-normal">
                        Healthy
                      </ErpStatusBadge>
                    )}
                    {summary.hasInTransit ? (
                      <ErpStatusBadge tone="sky" className="px-2 font-medium">
                        In Transit
                      </ErpStatusBadge>
                    ) : null}
                  </div>
                </td>
                {canEdit ? (
                  <td className="px-4 py-3 text-right">
                    <ErpButton
                      variant="secondary"
                      size="sm"
                      onClick={() => onEdit?.(product)}
                      className="min-h-8 py-1"
                    >
                      <Pencil className="size-3" aria-hidden />
                      <span>Edit</span>
                    </ErpButton>
                  </td>
                ) : null}
              </tr>
            );
          })}
    </ErpTableShell>
  );
}
