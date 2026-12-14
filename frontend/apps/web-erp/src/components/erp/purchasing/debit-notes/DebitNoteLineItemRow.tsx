"use client";

import type { DebitNoteReturnType, ProductDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ErpLineItemRowShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import {
  computeSimpleLineAmounts,
  resolveBranchStock,
} from "@/components/erp/shared/line-items/lineItemUtils";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import { DebitNoteLineItemFields } from "./DebitNoteLineItemFields";
import type { DraftDebitNoteLineState } from "./debitNoteLineUtils";

interface DebitNoteLineItemRowProps {
  line: DraftDebitNoteLineState;
  index: number;
  products: ProductDto[];
  branchId?: string | null;
  returnType: DebitNoteReturnType;
  idPrefix: string;
  canRemove: boolean;
  disabled?: boolean;
  onProductChange: (key: string, productId: string) => void;
  onUpdate: (key: string, patch: Partial<DraftDebitNoteLineState>) => void;
  onRemove: (key: string) => void;
}

export function DebitNoteLineItemRow({
  line,
  index,
  products,
  branchId,
  returnType,
  idPrefix,
  canRemove,
  disabled = false,
  onProductChange,
  onUpdate,
  onRemove,
}: DebitNoteLineItemRowProps) {
  const amounts = computeSimpleLineAmounts(
    line.qty,
    line.unit_price,
    line.tax_rate,
  );
  const selectedProduct = products.find((p) => p.id === line.product_id);
  const stockRecord = resolveBranchStock(selectedProduct, branchId);

  const headerMeta = selectedProduct ? (
    <span className="font-mono text-[10.5px] text-muted tabular-nums">
      On hand: {formatGroupedNumber(Number(stockRecord?.on_hand_qty ?? 0))}{" "}
      {selectedProduct.base_uom}
    </span>
  ) : returnType === "PHYSICAL_RETURN" ? (
    <span className="text-[11px] text-warning-ink">
      SKU required for Physical Return stock deduction
    </span>
  ) : line.supplier_bill_line_id ? (
    <span className="text-[11px] text-muted">Linked to Bill line</span>
  ) : undefined;

  return (
    <ErpLineItemRowShell
      variant="sheet"
      itemLabel={`Line ${String(index + 1).padStart(2, "0")}`}
      headerMeta={headerMeta}
      lineTotal={amounts.lineTotal}
      canRemove={canRemove}
      disabled={disabled}
      removeAriaLabel={`Remove debit note line ${index + 1}`}
      removeTitle={!canRemove ? "At least one line is required" : "Remove line"}
      onRemove={() => onRemove(line.key)}
      footer={
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted tabular-nums">
          <span>
            Subtotal {formatIdr(amounts.subtotal)} · PPN{" "}
            {formatIdr(amounts.taxAmount)}
          </span>
        </div>
      }
    >
      <DebitNoteLineItemFields
        line={line}
        products={products}
        selectedProduct={selectedProduct}
        returnType={returnType}
        taxRate={amounts.taxRate}
        disabled={disabled}
        idPrefix={idPrefix}
        onProductChange={onProductChange}
        onUpdate={onUpdate}
      />
    </ErpLineItemRowShell>
  );
}
