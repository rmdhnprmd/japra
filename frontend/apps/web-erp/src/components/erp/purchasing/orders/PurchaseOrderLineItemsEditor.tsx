"use client";

import type { ProductDto, ProjectSummaryDto } from "@japra/api-contract";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";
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
  projects?: ProjectSummaryDto[];
  branchId?: string | null;
  submitting?: boolean;
  idPrefix: string;
  title?: string;
  description?: string;
  variant?: "card" | "sheet";
  showLineNotes?: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftPoLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function PurchaseOrderLineItemsEditor({
  lines,
  products,
  projects = [],
  branchId,
  submitting = false,
  idPrefix,
  title = "Order Items",
  description = "Add 1–100 SKUs to this purchase order with UoM, unit price, and PPN rate.",
  variant = "card",
  showLineNotes = true,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: PurchaseOrderLineItemsEditorProps) {
  function handleProductChange(key: string, nextProductId: string) {
    const product = products.find((p) => p.id === nextProductId);
    const branchStock = resolveBranchStock(product, branchId);
    const currentLine = lines.find((line) => line.key === key);
    const currentPrice = Number(currentLine?.unit_price) || 0;
    const shouldPrefillPrice =
      currentPrice === 0 && branchStock && branchStock.avg_unit_cost > 0;

    onUpdateLine(key, {
      product_id: nextProductId,
      uom_name: product?.base_uom ?? "",
      tax_rate: String(product?.tax_rate ?? 0.11),
      ...(shouldPrefillPrice
        ? { unit_price: String(Math.round(branchStock.avg_unit_cost)) }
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
        <PurchaseOrderLineItemRow
          key={line.key}
          variant={variant}
          line={line}
          index={index}
          products={products}
          projects={projects}
          branchId={branchId}
          idPrefix={idPrefix}
          showLineNotes={showLineNotes}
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
