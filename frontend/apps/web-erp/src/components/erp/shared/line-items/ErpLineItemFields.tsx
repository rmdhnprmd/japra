"use client";

import type { ProductDto } from "@japra/api-contract";
import { ErpFormField, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { STANDARD_TAX_OPTIONS } from "./lineItemUtils";

export const ERP_SHEET_LINE_CONTROL_CLASS =
  "h-9 bg-surface border-line-strong/80 px-2.5 text-[13px] shadow-2xs transition focus:border-accent focus:ring-2 focus:ring-accent/15";

interface ErpProductSkuLineFieldsProps {
  idPrefix: string;
  lineKey: string;
  products: ProductDto[];
  uomOptions: readonly string[];
  productId: string;
  uomName: string;
  qty: string;
  unitPrice: string;
  onProductChange: (productId: string) => void;
  onUomChange: (uomName: string) => void;
  onQtyChange: (qty: string) => void;
  onUnitPriceChange: (unitPrice: string) => void;
  minPrice?: string;
  variant?: "card" | "sheet";
}

/**
 * Shared 12-column row for Product SKU, UoM, Quantity, and Unit Price across Sales and Purchasing.
 */
export function ErpProductSkuLineFields({
  idPrefix,
  lineKey,
  products,
  uomOptions,
  productId,
  uomName,
  qty,
  unitPrice,
  onProductChange,
  onUomChange,
  onQtyChange,
  onUnitPriceChange,
  minPrice = "0",
  variant = "card",
}: ErpProductSkuLineFieldsProps) {
  const isSheet = variant === "sheet";
  const controlClass = isSheet ? ERP_SHEET_LINE_CONTROL_CLASS : undefined;

  return (
    <div className={cn("grid sm:grid-cols-12 sm:items-end", isSheet ? "gap-3" : "gap-2.5")}>
      <ErpFormField
        htmlFor={`${idPrefix}-line-product-${lineKey}`}
        label="Product SKU"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-5"
      >
        <ErpSelect
          id={`${idPrefix}-line-product-${lineKey}`}
          name={`${idPrefix}_product_${lineKey}`}
          required
          value={productId}
          onChange={(e) => onProductChange(e.target.value)}
          className={controlClass}
        >
          <option value="">Select SKU...</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-line-uom-${lineKey}`}
        label="UoM"
        size="compact"
        labelTone="muted"
        className="sm:col-span-2"
      >
        <ErpSelect
          id={`${idPrefix}-line-uom-${lineKey}`}
          name={`${idPrefix}_uom_${lineKey}`}
          value={uomName}
          onChange={(e) => onUomChange(e.target.value)}
          disabled={uomOptions.length === 0}
          className={controlClass}
        >
          {uomOptions.length === 0 ? <option value="">—</option> : null}
          {uomOptions.map((uom) => (
            <option key={uom} value={uom}>
              {uom}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-line-qty-${lineKey}`}
        label="Qty"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-2"
      >
        <ErpInput
          id={`${idPrefix}-line-qty-${lineKey}`}
          name={`${idPrefix}_qty_${lineKey}`}
          type="number"
          min="0.01"
          step="0.01"
          required
          mono
          value={qty}
          onChange={(e) => onQtyChange(e.target.value)}
          className={cn(controlClass, isSheet && "tabular-nums")}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-line-price-${lineKey}`}
        label="Unit Price (IDR)"
        required
        size="compact"
        labelTone="muted"
        className="sm:col-span-3"
      >
        <ErpInput
          id={`${idPrefix}-line-price-${lineKey}`}
          name={`${idPrefix}_price_${lineKey}`}
          type="number"
          min={minPrice}
          step="1"
          required
          mono
          value={unitPrice}
          onChange={(e) => onUnitPriceChange(e.target.value)}
          className={cn(controlClass, isSheet && "tabular-nums")}
        />
      </ErpFormField>
    </div>
  );
}

interface ErpTaxRateSelectProps {
  id: string;
  name: string;
  taxRate: number;
  disabled?: boolean;
  onChange: (nextTaxRate: string) => void;
  customSuffix?: string;
  compact?: boolean;
  noMargin?: boolean;
  className?: string;
}

export function ErpTaxRateSelect({
  id,
  name,
  taxRate,
  disabled = false,
  onChange,
  customSuffix = "(Product default)",
  compact = true,
  noMargin = false,
  className,
}: ErpTaxRateSelectProps) {
  const taxValueStr = String(taxRate);
  const matchedStandardTax = STANDARD_TAX_OPTIONS.find(
    (opt) => Number(opt.value) === taxRate,
  );
  const formattedCustomPercent = Math.round(taxRate * 10000) / 100;

  return (
    <ErpSelect
      id={id}
      name={name}
      mono
      disabled={disabled}
      sizeVariant={compact ? "compact" : "default"}
      noMargin={noMargin}
      value={matchedStandardTax?.value ?? taxValueStr}
      onChange={(e) => onChange(e.target.value)}
      className={cn(!compact && !noMargin && "px-2 py-2", className)}
    >
      {STANDARD_TAX_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
      {!matchedStandardTax ? (
        <option value={taxValueStr}>
          {formattedCustomPercent}% {customSuffix}
        </option>
      ) : null}
    </ErpSelect>
  );
}
