"use client";

import type { ProductDto } from "@japra/api-contract";
import { SalesLineItemRow } from "@/components/erp/sales/SalesLineItemRow";
import type { DraftSalesLineState } from "@/components/erp/sales/salesLineUtils";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/ErpLineItemPrimitives";

interface SalesLineItemsEditorProps {
  lines: DraftSalesLineState[];
  products: ProductDto[];
  branchId?: string | null;
  submitting?: boolean;
  idPrefix: string;
  title?: string;
  description?: string;
  onAddLine: () => void;
  onChangeLines: (
    updater: (prev: DraftSalesLineState[]) => DraftSalesLineState[],
  ) => void;
}

export function SalesLineItemsEditor({
  lines,
  products,
  branchId,
  submitting = false,
  idPrefix,
  title = "Order Items",
  description = "Add 1–100 SKUs with UoM, unit price, discount, and PPN rate.",
  onAddLine,
  onChangeLines,
}: SalesLineItemsEditorProps) {
  function updateLine(key: string, patch: Partial<DraftSalesLineState>) {
    onChangeLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function handleProductChange(key: string, nextProductId: string) {
    const product = products.find((p) => p.id === nextProductId);

    onChangeLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        return {
          ...line,
          product_id: nextProductId,
          uom_name: product?.base_uom ?? "",
          tax_rate: String(product?.tax_rate ?? 0.11),
          unit_price: product
            ? String(Math.round(product.default_sell_price))
            : line.unit_price,
        };
      }),
    );
  }

  function removeLine(key: string) {
    onChangeLines((prev) =>
      prev.length > 1 ? prev.filter((line) => line.key !== key) : prev,
    );
  }

  return (
    <ErpLineItemsEditorShell
      title={`${title} (${lines.length})`}
      description={description}
      addLabel="Add Item"
      addDisabled={products.length === 0 || submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => (
        <SalesLineItemRow
          key={line.key}
          line={line}
          index={index}
          products={products}
          branchId={branchId}
          idPrefix={idPrefix}
          canRemove={lines.length > 1}
          disabled={submitting}
          onProductChange={handleProductChange}
          onUpdate={updateLine}
          onRemove={removeLine}
        />
      ))}
    </ErpLineItemsEditorShell>
  );
}
