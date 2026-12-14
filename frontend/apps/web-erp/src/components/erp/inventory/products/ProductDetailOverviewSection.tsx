"use client";

import type { ProductDto } from "@japra/api-contract";
import { CategoryPresetIcon, ProductThumbnail } from "@japra/ui/product";
import {
  Barcode,
  Boxes,
  FileText,
  Layers,
  Percent,
  Tag,
  Wallet,
} from "lucide-react";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailIdentityHeader,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatIdr } from "@/lib/workspace/formatters";
import { summarizeProductStock } from "./productStockUtils";

/**
 * Unboxed Quiet Luxury overview section for a Product dossier:
 * thumbnail + SKU/status identity header, core catalog specifications,
 * and alternate UoM conversion rows.
 */
export function ProductDetailOverviewSection({
  product,
}: {
  product: ProductDto;
}) {
  const summary = summarizeProductStock(product);
  const barcode = product.barcode?.trim() || null;
  const description = product.short_description?.trim() || null;

  return (
    <section className="py-7 first:pt-0 last:pb-0">
      <ErpDetailIdentityHeader
        name={product.name}
        code={product.sku}
        codeLabel="SKU"
        media={
          <div className="size-14 shrink-0 overflow-hidden rounded-2xl border border-line bg-bg">
            <ProductThumbnail
              imageDataUrl={product.image_data_url}
              iconKey={product.category_icon_key}
              name={product.name}
              size="thumb"
            />
          </div>
        }
        badges={
          <>
            {product.category_name ? (
              <ErpStatusBadge
                tone="surface"
                mono={false}
                className="inline-flex items-center gap-1 bg-bg px-2 text-[10.5px] font-medium"
              >
                <CategoryPresetIcon
                  iconKey={product.category_icon_key}
                  className="size-3 shrink-0"
                />
                <span>{product.category_name}</span>
              </ErpStatusBadge>
            ) : null}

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
          </>
        }
      />

      <ErpDetailFieldGrid className="mt-7 border-t border-line/70 pt-6">
        <ErpDetailField
          icon={Tag}
          label="Category"
          muted={!product.category_name}
        >
          {product.category_name ?? "Uncategorized"}
        </ErpDetailField>

        <ErpDetailField
          icon={Barcode}
          label="Barcode (EAN / UPC)"
          mono
          muted={!barcode}
        >
          {barcode ? (
            <span className="inline-flex items-center gap-1.5">
              <span>{barcode}</span>
              <ErpCopyButton
                value={barcode}
                ariaLabel="Copy product barcode"
                title={`Copy ${barcode}`}
                className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
                iconClassName="size-3"
              />
            </span>
          ) : (
            "—"
          )}
        </ErpDetailField>

        <ErpDetailField icon={Layers} label="Base UoM" mono>
          {product.base_uom}
        </ErpDetailField>

        <ErpDetailField icon={Boxes} label="Stock Tracking">
          {product.is_stock_tracked
            ? "Tracked · PSAK 202 Moving Average"
            : "Non-Stock / Service Item"}
        </ErpDetailField>

        <ErpDetailField icon={Percent} label="Tax Rate" mono>
          {product.tax_rate > 0
            ? `PPN ${product.tax_rate}%`
            : "0% (Tax Exempt)"}
        </ErpDetailField>

        <ErpDetailField icon={Wallet} label="Default Sell Price" mono>
          {formatIdr(product.default_sell_price)}
        </ErpDetailField>

        <ErpDetailField
          icon={FileText}
          label="Short Description"
          fullWidth
          muted={!description}
        >
          {description ?? "No description provided."}
        </ErpDetailField>
      </ErpDetailFieldGrid>

      {product.uoms.length > 0 ? (
        <div className="mt-6 border-t border-line/70 pt-6">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h3 className="text-[13px] font-semibold tracking-tight text-ink">
              Alternate UoM Conversions
            </h3>
            <span className="text-xs text-muted">
              {product.uoms.length} variant{product.uoms.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="divide-y divide-line/70 rounded-xl border border-line bg-bg/35">
            {product.uoms.map((uom) => (
              <div
                key={uom.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-ink">
                    1 {uom.uom_name}
                  </span>
                  <span className="text-muted">
                    = {uom.conversion_to_base} {product.base_uom}
                  </span>
                  {uom.barcode ? (
                    <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted">
                      {uom.barcode}
                    </span>
                  ) : null}
                </div>
                <span className="font-mono tabular-nums text-ink">
                  {uom.sell_price_override !== null
                    ? formatIdr(uom.sell_price_override)
                    : "Uses default price"}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
