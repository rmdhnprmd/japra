"use client";

import type { ProductDto } from "@japra/api-contract";
import { CreditNoteLineItemFields } from "@/components/erp/sales/credit-notes/CreditNoteLineItemFields";
import {
  computeDraftCreditNoteLineAmounts,
  type DraftCreditNoteLineState,
} from "@/components/erp/sales/credit-notes/creditNoteLineUtils";
import { resolveBranchStock } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpLineItemRowShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";

interface CreditNoteLineItemRowProps {
  line: DraftCreditNoteLineState;
  index: number;
  products: ProductDto[];
  branchId?: string | null;
  idPrefix?: string;
  variant?: "card" | "sheet";
  canRemove: boolean;
  disabled?: boolean;
  onProductChange: (key: string, productId: string) => void;
  onUpdate: (key: string, patch: Partial<DraftCreditNoteLineState>) => void;
  onRemove: (key: string) => void;
}

export function CreditNoteLineItemRow({
  line,
  index,
  products,
  branchId,
  idPrefix = "create-cn",
  variant = "card",
  canRemove,
  disabled = false,
  onProductChange,
  onUpdate,
  onRemove,
}: CreditNoteLineItemRowProps) {
  const isSheet = variant === "sheet";
  const amounts = computeDraftCreditNoteLineAmounts(line);
  const selectedProduct = products.find((p) => p.id === line.product_id);
  const stockRecord = resolveBranchStock(selectedProduct, branchId);
  const skuRequiredHint =
    line.return_condition === "AVAILABLE" && !line.product_id
      ? "Select a SKU if Warehouse needs to restock returned goods."
      : null;

  const sheetHeaderMeta = selectedProduct ? (
    <span className="font-mono text-[10.5px] text-muted tabular-nums">
      Stock: {formatGroupedNumber(Number(stockRecord?.on_hand_qty ?? 0))}{" "}
      {selectedProduct.base_uom}
    </span>
  ) : skuRequiredHint ? (
    <span className="text-[11px] text-warning-ink">{skuRequiredHint}</span>
  ) : undefined;

  return (
    <ErpLineItemRowShell
      variant={variant}
      itemLabel={isSheet ? `Line ${String(index + 1).padStart(2, "0")}` : `Line #${index + 1}`}
      headerMeta={isSheet ? sheetHeaderMeta : undefined}
      lineTotal={amounts.lineTotal}
      canRemove={canRemove}
      disabled={disabled}
      removeAriaLabel={`Remove credit note line ${index + 1}`}
      removeTitle={!canRemove ? "At least one line is required" : "Remove line"}
      onRemove={() => onRemove(line.key)}
      footer={
        isSheet ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted tabular-nums">
            <span>
              Subtotal {formatIdr(amounts.subtotal)} · PPN{" "}
              {formatIdr(amounts.taxAmount)}
            </span>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <span>
              Subtotal: {formatIdr(amounts.subtotal)} · PPN:{" "}
              {formatIdr(amounts.taxAmount)}
            </span>
            {selectedProduct ? (
              <span className="font-mono tabular-nums">
                Current Branch Stock:{" "}
                {formatGroupedNumber(Number(stockRecord?.on_hand_qty ?? 0))}{" "}
                {selectedProduct.base_uom}
              </span>
            ) : skuRequiredHint ? (
              <span className="text-warning-ink">{skuRequiredHint}</span>
            ) : null}
          </div>
        )
      }
    >
      <CreditNoteLineItemFields
        line={line}
        index={index}
        products={products}
        taxRate={amounts.taxRate}
        disabled={disabled}
        idPrefix={idPrefix}
        variant={variant}
        onProductChange={onProductChange}
        onUpdate={onUpdate}
      />
    </ErpLineItemRowShell>
  );
}
