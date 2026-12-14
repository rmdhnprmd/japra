"use client";

import type { DebitNoteReturnType, ProductDto } from "@japra/api-contract";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";
import { DebitNoteLineItemRow } from "./DebitNoteLineItemRow";
import type { DraftDebitNoteLineState } from "./debitNoteLineUtils";

interface DebitNoteLineItemsEditorProps {
  lines: DraftDebitNoteLineState[];
  products: ProductDto[];
  branchId?: string | null;
  returnType: DebitNoteReturnType;
  submitting?: boolean;
  idPrefix?: string;
  title?: string;
  description?: string;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftDebitNoteLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function DebitNoteLineItemsEditor({
  lines,
  products,
  branchId,
  returnType,
  submitting = false,
  idPrefix = "create-dn",
  title = "Debit Note Lines",
  description = "Add 1–100 return or vendor price-adjustment lines with quantity, unit price, and PPN.",
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: DebitNoteLineItemsEditorProps) {
  function handleProductChange(key: string, nextProductId: string) {
    const product = products.find((p) => p.id === nextProductId);
    const current = lines.find((l) => l.key === key);
    if (!product) {
      onUpdateLine(key, { product_id: undefined });
      return;
    }

    const stock = resolveBranchStock(product, branchId);
    const shouldAutofillPrice =
      (!current?.unit_price || Number(current.unit_price) <= 0) &&
      Number(stock?.avg_unit_cost ?? 0) > 0;

    onUpdateLine(key, {
      product_id: nextProductId,
      uom: product.base_uom,
      tax_rate: String(product.tax_rate),
      ...(!current?.description.trim()
        ? { description: `${product.sku} — ${product.name}` }
        : {}),
      ...(shouldAutofillPrice
        ? { unit_price: String(Math.round(Number(stock?.avg_unit_cost ?? 0))) }
        : {}),
    });
  }

  return (
    <ErpLineItemsEditorShell
      variant="sheet"
      title={`${title} (${lines.length})`}
      description={description}
      addLabel="Add Line"
      addDisabled={submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => (
        <DebitNoteLineItemRow
          key={line.key}
          idPrefix={idPrefix}
          line={line}
          index={index}
          products={products}
          branchId={branchId}
          returnType={returnType}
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
