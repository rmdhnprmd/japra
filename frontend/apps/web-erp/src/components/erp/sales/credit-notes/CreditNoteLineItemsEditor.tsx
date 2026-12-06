"use client";

import type { ProductDto } from "@japra/api-contract";
import { CreditNoteLineItemRow } from "@/components/erp/sales/credit-notes/CreditNoteLineItemRow";
import type { DraftCreditNoteLineState } from "@/components/erp/sales/credit-notes/creditNoteLineUtils";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface CreditNoteLineItemsEditorProps {
  lines: DraftCreditNoteLineState[];
  products: ProductDto[];
  branchId?: string | null;
  submitting?: boolean;
  idPrefix?: string;
  title?: string;
  description?: string;
  variant?: "card" | "sheet";
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftCreditNoteLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function CreditNoteLineItemsEditor({
  lines,
  products,
  branchId,
  submitting = false,
  idPrefix = "create-cn",
  title = "Credit Note Lines",
  description = "Add 1–100 return or price-adjustment lines with return condition, optional SKU, credit amount, and PPN rate.",
  variant = "card",
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: CreditNoteLineItemsEditorProps) {
  function handleProductChange(key: string, nextProductId: string) {
    const product = products.find((p) => p.id === nextProductId);

    onUpdateLine(key, {
      product_id: nextProductId,
      ...(product
        ? {
            tax_rate: String(product.tax_rate),
            unit_price: String(Math.round(product.default_sell_price)),
          }
        : {}),
    });
  }

  return (
    <ErpLineItemsEditorShell
      variant={variant}
      title={`${title} (${lines.length})`}
      description={description}
      addLabel="Add Line"
      addDisabled={submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => (
        <CreditNoteLineItemRow
          key={line.key}
          variant={variant}
          idPrefix={idPrefix}
          line={line}
          index={index}
          products={products}
          branchId={branchId}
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
