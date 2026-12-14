"use client";

import type { DebitNoteReturnType, ProductDto } from "@japra/api-contract";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { resolveProductUomOptions } from "@/components/erp/shared/line-items/lineItemUtils";
import { cn } from "@/lib/utils";
import type { DraftDebitNoteLineState } from "./debitNoteLineUtils";

interface DebitNoteLineItemFieldsProps {
  line: DraftDebitNoteLineState;
  products: ProductDto[];
  selectedProduct?: ProductDto;
  returnType: DebitNoteReturnType;
  taxRate: number;
  disabled: boolean;
  idPrefix: string;
  onProductChange: (key: string, productId: string) => void;
  onUpdate: (key: string, patch: Partial<DraftDebitNoteLineState>) => void;
}

export function DebitNoteLineItemFields({
  line,
  products,
  selectedProduct,
  returnType,
  taxRate,
  disabled,
  idPrefix,
  onProductChange,
  onUpdate,
}: DebitNoteLineItemFieldsProps) {
  const uomOptions = resolveProductUomOptions(selectedProduct, line.uom);

  return (
    <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
      <ErpFormField
        htmlFor={`${idPrefix}-product-${line.key}`}
        label={
          returnType === "PHYSICAL_RETURN"
            ? "Product / SKU"
            : "Product / SKU (Optional)"
        }
        required={returnType === "PHYSICAL_RETURN"}
        size="compact"
        labelTone="muted"
        className="sm:col-span-5"
      >
        <ErpSelect
          id={`${idPrefix}-product-${line.key}`}
          name={`${idPrefix}_product_${line.key}`}
          disabled={disabled}
          value={line.product_id ?? ""}
          onChange={(e) => onProductChange(line.key, e.target.value)}
          className={ERP_SHEET_LINE_CONTROL_CLASS}
        >
          <option value="">
            {returnType === "PHYSICAL_RETURN"
              ? "Select SKU to return..."
              : "General adjustment (no SKU)"}
          </option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-desc-${line.key}`}
        label="Description"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-7"
      >
        <ErpInput
          id={`${idPrefix}-desc-${line.key}`}
          name={`${idPrefix}_desc_${line.key}`}
          required
          disabled={disabled}
          maxLength={255}
          placeholder="Returned item or vendor rebate description"
          value={line.description}
          onChange={(e) => onUpdate(line.key, { description: e.target.value })}
          className={ERP_SHEET_LINE_CONTROL_CLASS}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-uom-${line.key}`}
        label="UoM"
        size="compact"
        labelTone="muted"
        className="sm:col-span-2"
      >
        {uomOptions.length > 0 ? (
          <ErpSelect
            id={`${idPrefix}-uom-${line.key}`}
            name={`${idPrefix}_uom_${line.key}`}
            disabled={disabled}
            value={line.uom || uomOptions[0] || ""}
            onChange={(e) => onUpdate(line.key, { uom: e.target.value })}
            className={ERP_SHEET_LINE_CONTROL_CLASS}
          >
            {uomOptions.map((uom) => (
              <option key={uom} value={uom}>
                {uom}
              </option>
            ))}
          </ErpSelect>
        ) : (
          <ErpInput
            id={`${idPrefix}-uom-${line.key}`}
            name={`${idPrefix}_uom_${line.key}`}
            disabled={disabled}
            maxLength={32}
            placeholder="pcs"
            value={line.uom}
            onChange={(e) => onUpdate(line.key, { uom: e.target.value })}
            className={ERP_SHEET_LINE_CONTROL_CLASS}
          />
        )}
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
          name={`${idPrefix}_qty_${line.key}`}
          type="number"
          min="0.01"
          step="0.01"
          required
          disabled={disabled}
          mono
          value={line.qty}
          onChange={(e) => onUpdate(line.key, { qty: e.target.value })}
          className={cn(ERP_SHEET_LINE_CONTROL_CLASS, "tabular-nums")}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-price-${line.key}`}
        label="Unit Price (IDR)"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-4"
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
          className={cn(ERP_SHEET_LINE_CONTROL_CLASS, "tabular-nums")}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-tax-${line.key}`}
        label="PPN"
        size="compact"
        labelTone="muted"
        className="sm:col-span-3"
      >
        <ErpTaxRateSelect
          id={`${idPrefix}-tax-${line.key}`}
          name={`${idPrefix}_tax_${line.key}`}
          taxRate={taxRate}
          disabled={disabled}
          compact={false}
          customSuffix="(Custom)"
          onChange={(tax_rate) => onUpdate(line.key, { tax_rate })}
          className={ERP_SHEET_LINE_CONTROL_CLASS}
        />
      </ErpFormField>
    </div>
  );
}
