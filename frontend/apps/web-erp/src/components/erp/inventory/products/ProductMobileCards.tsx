"use client";

import type { ProductDto } from "@japra/api-contract";
import { CategoryPresetIcon, ProductThumbnail } from "@japra/ui/product";
import { Archive, Pencil, RotateCcw } from "lucide-react";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { formatIdr } from "@/lib/workspace/formatters";
import { summarizeProductStock } from "./productStockUtils";

interface ProductMobileCardsProps {
  products: ProductDto[];
  canEdit?: boolean;
  onEdit?: (product: ProductDto) => void;
  onArchive?: (product: ProductDto) => void;
  onRestore?: (product: ProductDto) => void;
}

/** Responsive stacked card list for inventory products below the `lg` breakpoint. */
export function ProductMobileCards({
  products,
  canEdit = false,
  onEdit,
  onArchive,
  onRestore,
}: ProductMobileCardsProps) {
  return (
    <div className="space-y-3 lg:hidden">
      {products.map((product) => {
        const summary = summarizeProductStock(product);
        const isArchived = Boolean(product.deleted_at);
        const quickActions: ErpRowActionItem[] = [
          ...(canEdit && isArchived && onRestore
            ? [
                {
                  id: "restore",
                  label: "Restore product",
                  icon: RotateCcw,
                  tone: "accent" as const,
                  onSelect: () => onRestore(product),
                },
              ]
            : []),
          ...(canEdit && !isArchived && onEdit
            ? [
                {
                  id: "edit",
                  label: "Edit product",
                  icon: Pencil,
                  onSelect: () => onEdit(product),
                },
              ]
            : []),
          ...(canEdit && !isArchived && onArchive
            ? [
                {
                  id: "archive",
                  label: "Archive product",
                  icon: Archive,
                  tone: "danger" as const,
                  onSelect: () => onArchive(product),
                },
              ]
            : []),
        ];

        const altUoms =
          product.uoms.length > 0
            ? product.uoms
                .map((u) => `1 ${u.uom_name} = ${u.conversion_to_base} ${product.base_uom}`)
                .join(" · ")
            : null;
        const metaParts = [
          `UoM: ${product.base_uom}${altUoms ? ` (${altUoms})` : ""}`,
          summary.rackLocations.length > 0
            ? `Rack: ${summary.rackLocations.join(", ")}`
            : null,
        ].filter(Boolean);

        return (
          <ErpDocumentCard
            key={product.id}
            documentNumber={product.sku}
            badges={
              <>
                {isArchived ? (
                  <ErpStatusBadge tone="neutral" className="px-2 font-normal text-muted">
                    Archived
                  </ErpStatusBadge>
                ) : !product.is_stock_tracked ? (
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
                {!isArchived && summary.hasInTransit ? (
                  <ErpStatusBadge tone="sky" className="px-2 font-medium">
                    In Transit
                  </ErpStatusBadge>
                ) : null}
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
              </>
            }
            subtitle={
              <div className="flex items-center gap-2.5">
                <div className="size-9 shrink-0 overflow-hidden rounded-xl border border-line">
                  <ProductThumbnail
                    imageDataUrl={product.image_data_url}
                    iconKey={product.category_icon_key}
                    name={product.name}
                    size="thumb"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{product.name}</p>
                </div>
              </div>
            }
            meta={metaParts.join(" · ")}
            totalAmount={formatIdr(summary.displaySellPrice)}
            breakdown={`Avg Cost ${formatIdr(summary.avgUnitCost)}`}
            summarySlot={
              !product.is_stock_tracked ? (
                <span className="font-mono text-[11px] text-muted">Non-stock item</span>
              ) : summary.hasBranchStock ? (
                <span className="font-mono text-[11px] text-ink">
                  On-Hand: <span className="font-semibold">{summary.onHandQty}</span> · Avail:{" "}
                  {summary.availableQty}
                  {summary.inTransitQty > 0 ? ` · In-Transit: ${summary.inTransitQty}` : ""}
                </span>
              ) : (
                <span className="font-mono text-[11px] text-muted">0 (no branch stock)</span>
              )
            }
            quickActions={quickActions}
            quickActionsAriaLabel={`Actions for product ${product.sku}`}
            detailHref={`/inventory/products/${product.id}`}
            detailLabel="Details"
          />
        );
      })}
      <ErpAttachedPagination />
    </div>
  );
}
