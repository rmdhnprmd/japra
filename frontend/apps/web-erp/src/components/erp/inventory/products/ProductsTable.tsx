"use client";

import type { ProductDto } from "@japra/api-contract";
import { CategoryPresetIcon, ProductThumbnail } from "@japra/ui/product";
import { Archive, Eye, Pencil, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";
import type { ProductListSortKey } from "@/lib/workspace/workspaceClient";
import { ProductMobileCards } from "./ProductMobileCards";
import { summarizeProductStock } from "./productStockUtils";

export type ProductSortKey = ProductListSortKey;

export const PRODUCT_SORT_DEFAULT_DIRS: Partial<Record<ProductSortKey, ErpSortDir>> = {
  sku: "asc",
  name: "asc",
  base_uom: "asc",
  on_hand: "desc",
  avg_cost: "desc",
  sell_price: "desc",
  rack: "asc",
  status: "asc",
};

interface ProductsTableProps {
  products: ProductDto[];
  isFiltered?: boolean;
  canEdit?: boolean;
  onEdit?: (product: ProductDto) => void;
  onArchive?: (product: ProductDto) => void;
  onRestore?: (product: ProductDto) => void;
  sortKey?: ProductSortKey | null;
  sortDir?: ErpSortDir;
  onToggleSort?: (column: ProductSortKey) => void;
}

export function ProductsTable({
  products,
  isFiltered = false,
  canEdit = false,
  onEdit,
  onArchive,
  onRestore,
  sortKey = null,
  sortDir = "asc",
  onToggleSort,
}: ProductsTableProps) {
  const router = useRouter();
  const emptyMessage = isFiltered
    ? "No products match the current filter."
    : "No products found for this branch scope yet.";

  if (products.length === 0) {
    return <ErpStatusBox message={emptyMessage} />;
  }

  const renderHeader = (
    label: string,
    column: ProductSortKey,
    align: "left" | "right" = "left",
    className?: string,
  ) =>
    onToggleSort ? (
      <ErpSortableTableHeader
        label={label}
        column={column}
        activeKey={sortKey}
        activeDir={sortDir}
        align={align}
        className={className}
        onToggle={onToggleSort}
      />
    ) : (
      <th
        className={
          align === "right"
            ? `whitespace-nowrap px-3 py-3 text-right ${className ?? ""}`
            : `whitespace-nowrap px-3 py-3 ${className ?? ""}`
        }
      >
        {label}
      </th>
    );

  return (
    <div className="space-y-3">
      <ProductMobileCards
        products={products}
        canEdit={canEdit}
        onEdit={onEdit}
        onArchive={onArchive}
        onRestore={onRestore}
      />

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[920px] border-collapse"
        head={
          <tr className="tracking-wider">
            {renderHeader("SKU & Product", "sku", "left", "min-w-[240px]")}
            {renderHeader("UoM", "base_uom")}
            {renderHeader("Branch Stock", "on_hand")}
            {renderHeader("Avg Cost (PSAK 202)", "avg_cost", "right")}
            {renderHeader("Sell Price", "sell_price", "right")}
            {renderHeader("Rack", "rack")}
            {renderHeader("Status", "status")}
            <th className="whitespace-nowrap px-3 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {products.map((product) => {
          const summary = summarizeProductStock(product);
          const isArchived = Boolean(product.deleted_at);
          const detailHref = `/inventory/products/${product.id}`;
          const rowActions: ErpRowActionItem[] = [
            {
              id: "view",
              label: "View details",
              icon: Eye,
              onSelect: () => router.push(detailHref),
            },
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

          return (
            <tr key={product.id} className="hover:bg-surface-2/60">
              <td className="px-3 py-3">
                <div className="flex items-start gap-3">
                  <Link
                    href={detailHref}
                    className="size-10 shrink-0 overflow-hidden rounded-xl border border-line transition hover:border-accent/50"
                  >
                    <ProductThumbnail
                      imageDataUrl={product.image_data_url}
                      iconKey={product.category_icon_key}
                      name={product.name}
                      size="thumb"
                    />
                  </Link>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={detailHref}
                        className="font-mono text-[11px] font-semibold text-accent hover:underline"
                      >
                        {product.sku}
                      </Link>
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
                    <Link
                      href={detailHref}
                      className="block font-medium text-ink transition hover:text-accent hover:underline"
                    >
                      {product.name}
                    </Link>
                  </div>
                </div>
              </td>
              <td className="px-3 py-3">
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
              <td className="px-3 py-3 font-mono">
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
              <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-ink">
                {formatIdr(summary.avgUnitCost)}
              </td>
              <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-ink">
                {formatIdr(summary.displaySellPrice)}
              </td>
              <td className="px-3 py-3">
                {summary.rackLocations.length > 0 ? (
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
                  </div>
                ) : (
                  <span className="font-mono text-xs text-muted/60">—</span>
                )}
              </td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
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
                </div>
              </td>
              <td className="whitespace-nowrap px-3 py-3 text-right">
                <ErpRowActionMenu
                  ariaLabel={`Actions for product ${product.sku}`}
                  menuLabel={`Actions for ${product.name}`}
                  title="Product actions"
                  items={rowActions}
                />
              </td>
            </tr>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
