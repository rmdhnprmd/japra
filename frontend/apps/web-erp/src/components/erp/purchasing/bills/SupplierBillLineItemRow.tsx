"use client";

import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLineItemRowShell,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { computeSimpleLineAmounts } from "@/components/erp/shared/line-items/lineItemUtils";
import type { DraftBillLineState } from "./supplierBillLineUtils";

interface SupplierBillLineItemRowProps {
  line: DraftBillLineState;
  index: number;
  idPrefix: string;
  canRemove: boolean;
  disabled: boolean;
  onUpdate: (key: string, patch: Partial<DraftBillLineState>) => void;
  onRemove: (key: string) => void;
}

export function SupplierBillLineItemRow({
  line,
  index,
  idPrefix,
  canRemove,
  disabled,
  onUpdate,
  onRemove,
}: SupplierBillLineItemRowProps) {
  const { taxRate, lineTotal } = computeSimpleLineAmounts(
    line.qty,
    line.unit_price,
    line.tax_rate,
  );

  return (
    <ErpLineItemRowShell
      itemLabel={`Line #${index + 1}`}
      lineTotal={lineTotal}
      canRemove={canRemove}
      disabled={disabled}
      removeAriaLabel={`Remove line ${index + 1}`}
      onRemove={() => onRemove(line.key)}
    >
      <div className="grid gap-2.5 sm:grid-cols-12 sm:items-end">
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
            maxLength={255}
            placeholder="Item or service description on invoice"
            value={line.description}
            onChange={(e) => onUpdate(line.key, { description: e.target.value })}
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
            mono
            value={line.qty}
            onChange={(e) => onUpdate(line.key, { qty: e.target.value })}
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
            min="0"
            step="100"
            required
            mono
            value={line.unit_price}
            onChange={(e) => onUpdate(line.key, { unit_price: e.target.value })}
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
            compact={false}
            customSuffix="(Custom)"
            onChange={(tax_rate) => onUpdate(line.key, { tax_rate })}
          />
        </ErpFormField>
      </div>
    </ErpLineItemRowShell>
  );
}
