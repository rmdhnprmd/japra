"use client";

import type { ProductDto } from "@japra/api-contract";
import {
  computeDraftSalesLineAmounts,
  type DraftSalesLineState,
} from "@/components/erp/sales/shared/salesLineUtils";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLineItemRowShell,
  ErpProductSkuLineFields,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import {
  resolveBranchStock,
  resolveProductUomOptions,
} from "@/components/erp/shared/line-items/lineItemUtils";
import { formatIdr } from "@/lib/workspace/formatters";

interface SalesLineItemRowProps {
  line: DraftSalesLineState;
  index: number;
  products: ProductDto[];
  branchId?: string | null;
  idPrefix: string;
  canRemove: boolean;
  disabled: boolean;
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
  onProductChange,
  onUpdate,
  onRemove,
}: SalesLineItemRowProps) {
  const product = products.find((p) => p.id === line.product_id);
  const branchStock = resolveBranchStock(product, branchId);
  const uomOptions = resolveProductUomOptions(product, line.uom_name);
  const { taxRate, lineTotal } = computeDraftSalesLineAmounts(line);

  return (
    <ErpLineItemRowShell
      itemLabel={`Item #${index + 1}`}
      lineTotal={lineTotal}
      canRemove={canRemove}
      disabled={disabled}
      removeAriaLabel={`Remove item ${index + 1}`}
      removeTitle={!canRemove ? "At least one item is required" : "Remove item"}
      onRemove={() => onRemove(line.key)}
      footer={
        product ? (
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

      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-12 sm:items-center">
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
            step="100"
            sizeVariant="compact"
            mono
            value={line.discount_amount}
            onChange={(e) => onUpdate(line.key, { discount_amount: e.target.value })}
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
            onChange={(tax_rate) => onUpdate(line.key, { tax_rate })}
          />
        </ErpFormField>
      </div>
    </ErpLineItemRowShell>
  );
}
