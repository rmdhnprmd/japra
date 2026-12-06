"use client";

import type { ProductDto } from "@japra/api-contract";
import { SalesLineItemRow } from "@/components/erp/sales/shared/SalesLineItemRow";
import type { DraftSalesLineState } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface SalesLineItemsEditorProps {
  lines: DraftSalesLineState[];
  products: ProductDto[];
  branchId?: string | null;
  submitting?: boolean;
  idPrefix: string;
  title?: string;
  description?: string;
  variant?: "card" | "sheet";
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftSalesLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function SalesLineItemsEditor({
  lines,
  products,
  branchId,
  submitting = false,
  idPrefix,
  title = "Order Items",
  description = "Add 1–100 SKUs with UoM, unit price, discount, and PPN rate.",
  variant = "card",
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: SalesLineItemsEditorProps) {
  function handleProductChange(key: string, nextProductId: string) {
    const product = products.find((p) => p.id === nextProductId);

    onUpdateLine(key, {
      product_id: nextProductId,
      uom_name: product?.base_uom ?? "",
      tax_rate: String(product?.tax_rate ?? 0.11),
      ...(product
        ? { unit_price: String(Math.round(product.default_sell_price)) }
        : {}),
    });
  }

  return (
    <ErpLineItemsEditorShell
      variant={variant}
      title={`${title} (${lines.length})`}
      description={description}
      addLabel="Add Item"
      addDisabled={products.length === 0 || submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => (
        <SalesLineItemRow
          key={line.key}
          variant={variant}
          line={line}
          index={index}
          products={products}
          branchId={branchId}
          idPrefix={idPrefix}
          canRemove={lines.length > 1}
          disabled={submitting}
          onProductChange={handleProductChange}
          onUpdate={onUpdateLine}
          onRemove={onRemoveLine}
        />
      ))}
    </ErpLineItemsEditorShell>
  );
}
