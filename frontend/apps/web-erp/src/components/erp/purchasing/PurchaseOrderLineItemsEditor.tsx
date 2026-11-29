"use client";

import type { ProductDto } from "@japra/api-contract";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/ErpLineItemPrimitives";
import { resolveBranchStock } from "@/components/erp/shared/lineItemUtils";
import { PurchaseOrderLineItemRow } from "./PurchaseOrderLineItemRow";
import type { DraftPoLineState } from "./purchaseOrderLineUtils";

export {
  buildDraftPoLinesFromOrder,
  calculateDraftPoTotals,
  createEmptyDraftPoLine,
  serializeDraftPoLines,
  type DraftPoLineState,
  type DraftPoTotals,
} from "./purchaseOrderLineUtils";

interface PurchaseOrderLineItemsEditorProps {
  lines: DraftPoLineState[];
  products: ProductDto[];
  branchId?: string | null;
  submitting?: boolean;
  idPrefix: string;
  showLineNotes?: boolean;
  onAddLine: () => void;
  onChangeLines: (updater: (prev: DraftPoLineState[]) => DraftPoLineState[]) => void;
}

export function PurchaseOrderLineItemsEditor({
  lines,
  products,
  branchId,
  submitting = false,
  idPrefix,
  showLineNotes = true,
  onAddLine,
  onChangeLines,
}: PurchaseOrderLineItemsEditorProps) {
  function updateLine(key: string, patch: Partial<DraftPoLineState>) {
    onChangeLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function handleProductChange(key: string, nextProductId: string) {
    const product = products.find((p) => p.id === nextProductId);
    const branchStock = resolveBranchStock(product, branchId);

    onChangeLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        const currentPrice = Number(line.unit_price) || 0;
        const shouldPrefillPrice =
          currentPrice === 0 && branchStock && branchStock.avg_unit_cost > 0;
        return {
          ...line,
          product_id: nextProductId,
          uom_name: product?.base_uom ?? "",
          tax_rate: String(product?.tax_rate ?? 0.11),
          unit_price: shouldPrefillPrice
            ? String(Math.round(branchStock.avg_unit_cost))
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
      title={`Order Items (${lines.length})`}
      description="Add 1–100 SKUs to this purchase order with UoM, unit price, and PPN rate."
      addLabel="Add Item"
      addDisabled={products.length === 0 || submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => (
        <PurchaseOrderLineItemRow
          key={line.key}
          line={line}
          index={index}
          products={products}
          branchId={branchId}
          idPrefix={idPrefix}
          showLineNotes={showLineNotes}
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
