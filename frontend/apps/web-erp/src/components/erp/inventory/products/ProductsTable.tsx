"use client";

import type { ProductDto } from "@japra/api-contract";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import type { ProductListSortKey } from "@/lib/workspace/workspaceClient";
import { ProductMobileCards } from "./ProductMobileCards";
import { ProductTableRow } from "./ProductTableRow";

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
        {products.map((product) => (
          <ProductTableRow
            key={product.id}
            product={product}
            canEdit={canEdit}
            onEdit={onEdit}
            onArchive={onArchive}
            onRestore={onRestore}
          />
        ))}
      </ErpTableShell>
    </div>
  );
}
