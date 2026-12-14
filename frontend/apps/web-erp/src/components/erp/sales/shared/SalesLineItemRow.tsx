"use client";

import type { ProductDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  computeDraftSalesLineAmounts,
  isLineDiscountExceedingSubtotal,
  type DraftSalesLineState,
} from "@/components/erp/sales/shared/salesLineUtils";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
  ErpProductSkuLineFields,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import {
  resolveBranchStock,
  resolveProductUomOptions,
} from "@/components/erp/shared/line-items/lineItemUtils";
import { cn } from "@/lib/utils";

interface SalesLineItemRowProps {
  line: DraftSalesLineState;
  index: number;
  products: ProductDto[];
  branchId?: string | null;
  idPrefix: string;
  canRemove: boolean;
  disabled: boolean;
  variant?: "card" | "sheet";
  onProductChange: (key: string, productId: string) => void;
  onUpdate: (key: string, patch: Partial<DraftSalesLineState>) => void;
  onRemove: (key: string) => void;
}

export function SalesLineItemRow({
  line,
  index,
  products,
  branchId,
  idPrefix,
  canRemove,
  disabled,
  variant = "card",
  onProductChange,
  onUpdate,
  onRemove,
}: SalesLineItemRowProps) {
  const isSheet = variant === "sheet";
  const product = products.find((p) => p.id === line.product_id);
  const branchStock = resolveBranchStock(product, branchId);
  const uomOptions = resolveProductUomOptions(product, line.uom_name);
  const { taxRate, grossSubtotal, netSubtotal, taxAmount, lineTotal } =
    computeDraftSalesLineAmounts(line);
  const discountExceedsSubtotal = isLineDiscountExceedingSubtotal(line);

  const productMeta = product ? (
    <span className="font-mono text-[10.5px] text-muted tabular-nums">
      {branchStock
        ? `Stock: ${branchStock.available_qty} ${product.base_uom} · `
        : ""}
      Default {formatIdr(product.default_sell_price)}
    </span>
  ) : null;

  return (
    <ErpLineItemRowShell
      variant={variant}
      itemLabel={isSheet ? `Item ${String(index + 1).padStart(2, "0")}` : `Item #${index + 1}`}
      headerMeta={isSheet ? productMeta : undefined}
      lineTotal={lineTotal}
      canRemove={canRemove}
      disabled={disabled}
      removeAriaLabel={`Remove item ${index + 1}`}
      removeTitle={!canRemove ? "At least one item is required" : "Remove item"}
      onRemove={() => onRemove(line.key)}
      footer={
        !isSheet && product ? (
          <p className="mt-2 font-mono text-[10px] text-muted">
            {branchStock
              ? `Branch stock: ${branchStock.available_qty} ${product.base_uom} available · `
              : ""}
            Default sell price: {formatIdr(product.default_sell_price)}
          </p>
        ) : null
      }
    >
      <ErpProductSkuLineFields
        variant={variant}
        idPrefix={idPrefix}
        lineKey={line.key}
        products={products}
        uomOptions={uomOptions}
        productId={line.product_id}
        uomName={line.uom_name}
        qty={line.qty}
        unitPrice={line.unit_price}
        onProductChange={(productId) => onProductChange(line.key, productId)}
        onUomChange={(uom_name) => onUpdate(line.key, { uom_name })}
        onQtyChange={(qty) => onUpdate(line.key, { qty })}
        onUnitPriceChange={(unit_price) => onUpdate(line.key, { unit_price })}
      />

      <div
        className={cn(
          "grid sm:grid-cols-12 sm:items-end",
          isSheet ? "mt-3 gap-3" : "mt-2.5 gap-2.5 sm:items-center",
        )}
      >
        <ErpFormField
          htmlFor={`${idPrefix}-line-discount-${line.key}`}
          label="Discount (IDR)"
          size="compact"
          labelTone="muted"
          className="sm:col-span-4"
        >
          <ErpInput
            id={`${idPrefix}-line-discount-${line.key}`}
            name={`${idPrefix}_discount_${line.key}`}
            type="number"
            min="0"
            max={grossSubtotal > 0 ? grossSubtotal : 0}
            step="100"
            sizeVariant={isSheet ? "default" : "compact"}
            mono
            aria-invalid={discountExceedsSubtotal || undefined}
            value={line.discount_amount}
            onChange={(e) => onUpdate(line.key, { discount_amount: e.target.value })}
            className={cn(
              isSheet ? cn(ERP_SHEET_LINE_CONTROL_CLASS, "tabular-nums") : undefined,
              discountExceedsSubtotal ? "border-danger focus:border-danger" : undefined,
            )}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-line-tax-${line.key}`}
          label="Tax / PPN"
          size="compact"
          labelTone="muted"
          className="sm:col-span-4"
        >
          <ErpTaxRateSelect
            id={`${idPrefix}-line-tax-${line.key}`}
            name={`${idPrefix}_tax_${line.key}`}
            taxRate={taxRate}
            compact={!isSheet}
            onChange={(tax_rate) => onUpdate(line.key, { tax_rate })}
            className={isSheet ? ERP_SHEET_LINE_CONTROL_CLASS : undefined}
          />
        </ErpFormField>

        {isSheet && lineTotal > 0 ? (
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5 pb-2 font-mono text-[11px] text-muted tabular-nums sm:col-span-4">
            <span>Net {formatIdr(netSubtotal)}</span>
            <span>PPN {formatIdr(taxAmount)}</span>
          </div>
        ) : null}
      </div>

      {discountExceedsSubtotal ? (
        <p role="alert" className="mt-1.5 text-[11px] font-medium text-danger">
          Discount cannot exceed line subtotal ({formatIdr(grossSubtotal)}).
        </p>
      ) : null}
    </ErpLineItemRowShell>
  );
}
