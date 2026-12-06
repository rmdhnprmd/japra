"use client";

import type { ProductDto, ReturnCondition } from "@japra/api-contract";
import {
  RETURN_CONDITION_OPTIONS,
  type DraftCreditNoteLineState,
} from "@/components/erp/sales/credit-notes/creditNoteLineUtils";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface CreditNoteLineItemFieldsProps {
  line: DraftCreditNoteLineState;
  index: number;
  products: ProductDto[];
  taxRate: number;
  disabled: boolean;
  idPrefix?: string;
  variant?: "card" | "sheet";
  onProductChange: (key: string, productId: string) => void;
  onUpdate: (key: string, patch: Partial<DraftCreditNoteLineState>) => void;
}

/**
 * Field controls for return condition, optional SKU, quantity, unit credit, and PPN rate.
 */
export function CreditNoteLineItemFields({
  line,
  index,
  products,
  taxRate,
  disabled,
  idPrefix = "create-cn",
  variant = "card",
  onProductChange,
  onUpdate,
}: CreditNoteLineItemFieldsProps) {
  const isSheet = variant === "sheet";
  const controlClass = isSheet ? ERP_SHEET_LINE_CONTROL_CLASS : undefined;

  return (
    <div className="grid gap-2.5 sm:grid-cols-12">
      <ErpFormField
        htmlFor={`${idPrefix}-condition-${line.key}`}
        label="Return Condition"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-5"
      >
        <ErpSelect
          id={`${idPrefix}-condition-${line.key}`}
          name={`line_${index}_return_condition`}
          sizeVariant="compact"
          required
          disabled={disabled}
          className={controlClass}
          value={line.return_condition}
          onChange={(e) =>
            onUpdate(line.key, {
              return_condition: e.target.value as ReturnCondition,
            })
          }
        >
          {RETURN_CONDITION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-sku-${line.key}`}
        label="Product SKU (optional for Price Adjustment)"
        size="compact"
        labelTone="muted"
        className="sm:col-span-7"
      >
        <ErpSelect
          id={`${idPrefix}-sku-${line.key}`}
          name={`line_${index}_product_id`}
          sizeVariant="compact"
          disabled={disabled}
          className={controlClass}
          value={line.product_id}
          onChange={(e) => onProductChange(line.key, e.target.value)}
        >
          <option value="">No SKU (Price Adjustment / Service)...</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name} ({formatIdr(p.default_sell_price)})
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-qty-${line.key}`}
        label="Qty"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-3"
      >
        <ErpInput
          id={`${idPrefix}-qty-${line.key}`}
          name={`line_${index}_qty`}
          sizeVariant="compact"
          mono
          type="number"
          min="0.01"
          step="0.01"
          required
          disabled={disabled}
          className={cn("tabular-nums", controlClass)}
          value={line.qty}
          onChange={(e) => onUpdate(line.key, { qty: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-price-${line.key}`}
        label="Unit Credit Amount (IDR)"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-5"
      >
        <ErpInput
          id={`${idPrefix}-price-${line.key}`}
          name={`line_${index}_unit_price`}
          sizeVariant="compact"
          mono
          type="number"
          min="0"
          step="1"
          required
          disabled={disabled}
          className={cn("tabular-nums", controlClass)}
          value={line.unit_price}
          onChange={(e) => onUpdate(line.key, { unit_price: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-tax-${line.key}`}
        label="PPN"
        size="compact"
        labelTone="muted"
        className="sm:col-span-4"
      >
        <ErpTaxRateSelect
          id={`${idPrefix}-tax-${line.key}`}
          name={`line_${index}_tax_rate`}
          taxRate={taxRate}
          className={controlClass}
          onChange={(nextTaxRate) =>
            onUpdate(line.key, { tax_rate: nextTaxRate })
          }
        />
      </ErpFormField>
    </div>
  );
}
