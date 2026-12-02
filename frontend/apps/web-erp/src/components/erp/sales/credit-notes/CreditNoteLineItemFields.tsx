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
import { ErpTaxRateSelect } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

interface CreditNoteLineItemFieldsProps {
  line: DraftCreditNoteLineState;
  index: number;
  products: ProductDto[];
  taxRate: number;
  disabled: boolean;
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
  onProductChange,
  onUpdate,
}: CreditNoteLineItemFieldsProps) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-12">
      <ErpFormField
        htmlFor={`create-cn-condition-${line.key}`}
        label="Return Condition"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-5"
      >
        <ErpSelect
          id={`create-cn-condition-${line.key}`}
          name={`line_${index}_return_condition`}
          sizeVariant="compact"
          required
          disabled={disabled}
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
        htmlFor={`create-cn-sku-${line.key}`}
        label="Product SKU (optional for Price Adjustment)"
        size="compact"
        labelTone="muted"
        className="sm:col-span-7"
      >
        <ErpSelect
          id={`create-cn-sku-${line.key}`}
          name={`line_${index}_product_id`}
          sizeVariant="compact"
          disabled={disabled}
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
        htmlFor={`create-cn-qty-${line.key}`}
        label="Qty"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-3"
      >
        <ErpInput
          id={`create-cn-qty-${line.key}`}
          name={`line_${index}_qty`}
          sizeVariant="compact"
          mono
          type="number"
          min="0.01"
          step="0.01"
          required
          disabled={disabled}
          value={line.qty}
          onChange={(e) => onUpdate(line.key, { qty: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`create-cn-price-${line.key}`}
        label="Unit Credit Amount (IDR)"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-5"
      >
        <ErpInput
          id={`create-cn-price-${line.key}`}
          name={`line_${index}_unit_price`}
          sizeVariant="compact"
          mono
          type="number"
          min="0"
          step="1"
          required
          disabled={disabled}
          value={line.unit_price}
          onChange={(e) => onUpdate(line.key, { unit_price: e.target.value })}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`create-cn-tax-${line.key}`}
        label="PPN"
        size="compact"
        labelTone="muted"
        className="sm:col-span-4"
      >
        <ErpTaxRateSelect
          id={`create-cn-tax-${line.key}`}
          name={`line_${index}_tax_rate`}
          taxRate={taxRate}
          onChange={(nextTaxRate) =>
            onUpdate(line.key, { tax_rate: nextTaxRate })
          }
        />
      </ErpFormField>
    </div>
  );
}
