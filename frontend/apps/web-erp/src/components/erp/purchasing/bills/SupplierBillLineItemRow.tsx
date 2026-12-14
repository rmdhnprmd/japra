"use client";

import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { computeSimpleLineAmounts } from "@/components/erp/shared/line-items/lineItemUtils";
import { cn } from "@/lib/utils";
import type { DraftBillLineState } from "./supplierBillLineUtils";

interface SupplierBillLineItemRowProps {
  line: DraftBillLineState;
  index: number;
  idPrefix: string;
  canRemove: boolean;
  disabled: boolean;
  variant?: "card" | "sheet";
  onUpdate: (key: string, patch: Partial<DraftBillLineState>) => void;
  onRemove: (key: string) => void;
}

export function SupplierBillLineItemRow({
  line,
  index,
  idPrefix,
  canRemove,
  disabled,
  variant = "card",
  onUpdate,
  onRemove,
}: SupplierBillLineItemRowProps) {
  const { taxRate, lineTotal } = computeSimpleLineAmounts(
    line.qty,
    line.unit_price,
    line.tax_rate,
  );
  const isSheet = variant === "sheet";
  const controlClass = isSheet ? ERP_SHEET_LINE_CONTROL_CLASS : undefined;

  return (
    <ErpLineItemRowShell
      variant={variant}
      itemLabel={`Line #${index + 1}`}
      headerMeta={
        isSheet && line.purchase_order_line_id ? (
          <span className="text-[11px] text-muted">Linked to PO</span>
        ) : undefined
      }
      lineTotal={lineTotal}
      canRemove={canRemove}
      disabled={disabled}
      removeAriaLabel={`Remove line ${index + 1}`}
      onRemove={() => onRemove(line.key)}
    >
      <div className={cn("grid sm:grid-cols-12 sm:items-end", isSheet ? "gap-3" : "gap-2.5")}>
        <ErpFormField
          htmlFor={`${idPrefix}-desc-${line.key}`}
          label="Description"
          required
          size="compact"
          labelTone="muted"
          className="sm:col-span-5"
        >
          <ErpInput
            id={`${idPrefix}-desc-${line.key}`}
            name={`${idPrefix}_desc_${line.key}`}
            required
            disabled={disabled}
            maxLength={255}
            placeholder="Item or service description on invoice"
            value={line.description}
            onChange={(e) => onUpdate(line.key, { description: e.target.value })}
            className={controlClass}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-qty-${line.key}`}
          label="Qty"
          required
          size="compact"
          labelTone="muted"
          className="sm:col-span-2"
        >
          <ErpInput
            id={`${idPrefix}-qty-${line.key}`}
            name={`${idPrefix}_qty_${line.key}`}
            type="number"
            min="0.01"
            step="0.01"
            required
            disabled={disabled}
            mono
            value={line.qty}
            onChange={(e) => onUpdate(line.key, { qty: e.target.value })}
            className={cn(controlClass, isSheet && "tabular-nums")}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-price-${line.key}`}
          label="Unit Price (IDR)"
          required
          size="compact"
          labelTone="muted"
          className="sm:col-span-3"
        >
          <ErpInput
            id={`${idPrefix}-price-${line.key}`}
            name={`${idPrefix}_price_${line.key}`}
            type="number"
            min="1"
            step="1"
            required
            disabled={disabled}
            mono
            value={line.unit_price}
            onChange={(e) => onUpdate(line.key, { unit_price: e.target.value })}
            className={cn(controlClass, isSheet && "tabular-nums")}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-tax-${line.key}`}
          label="PPN"
          size="compact"
          labelTone="muted"
          className="sm:col-span-2"
        >
          <ErpTaxRateSelect
            id={`${idPrefix}-tax-${line.key}`}
            name={`${idPrefix}_tax_${line.key}`}
            taxRate={taxRate}
            disabled={disabled}
            compact={false}
            customSuffix="(Custom)"
            onChange={(tax_rate) => onUpdate(line.key, { tax_rate })}
            className={controlClass}
          />
        </ErpFormField>
      </div>
    </ErpLineItemRowShell>
  );
}
