"use client";

import type { ProductDto } from "@japra/api-contract";
import { CreditNoteLineItemRow } from "@/components/erp/sales/CreditNoteLineItemRow";
import type { DraftCreditNoteLineState } from "@/components/erp/sales/creditNoteLineUtils";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/ErpLineItemPrimitives";

interface CreditNoteLineItemsEditorProps {
  lines: DraftCreditNoteLineState[];
  products: ProductDto[];
  branchId?: string | null;
  submitting?: boolean;
  onAddLine: () => void;
  onChangeLines: (
    updater: (prev: DraftCreditNoteLineState[]) => DraftCreditNoteLineState[],
  ) => void;
}

export function CreditNoteLineItemsEditor({
  lines,
  products,
  branchId,
  submitting = false,
  onAddLine,
  onChangeLines,
}: CreditNoteLineItemsEditorProps) {
  function updateLine(key: string, patch: Partial<DraftCreditNoteLineState>) {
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
          tax_rate: product ? String(product.tax_rate) : line.tax_rate,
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
      title={`Credit Note Lines (${lines.length})`}
      description="Add 1–100 return or price-adjustment lines with return condition, optional SKU, credit amount, and PPN rate."
      addDisabled={submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => (
        <CreditNoteLineItemRow
          key={line.key}
          line={line}
          index={index}
          products={products}
          branchId={branchId}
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
