"use client";

import type { ProductDto } from "@japra/api-contract";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLineItemRowShell,
  ErpProductSkuLineFields,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import {
  computeSimpleLineAmounts,
  resolveBranchStock,
  resolveProductUomOptions,
} from "@/components/erp/shared/line-items/lineItemUtils";
import { formatIdr } from "@/lib/workspace/formatters";
import type { DraftPoLineState } from "./purchaseOrderLineUtils";

interface PurchaseOrderLineItemRowProps {
  line: DraftPoLineState;
  index: number;
  products: ProductDto[];
  branchId?: string | null;
  idPrefix: string;
  showLineNotes: boolean;
  canRemove: boolean;
  disabled: boolean;
  onProductChange: (key: string, productId: string) => void;
  onUpdate: (key: string, patch: Partial<DraftPoLineState>) => void;
  onRemove: (key: string) => void;
}

export function PurchaseOrderLineItemRow({
  line,
  index,
  products,
  branchId,
  idPrefix,
  showLineNotes,
  canRemove,
  disabled,
  onProductChange,
  onUpdate,
  onRemove,
}: PurchaseOrderLineItemRowProps) {
  const product = products.find((p) => p.id === line.product_id);
  const branchStock = resolveBranchStock(product, branchId);
  const uomOptions = resolveProductUomOptions(product, line.uom_name);
  const { taxRate, lineTotal } = computeSimpleLineAmounts(
    line.ordered_qty,
    line.unit_price,
    line.tax_rate,
  );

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
        branchStock ? (
          <p className="mt-2 font-mono text-[10px] text-muted">
            Branch stock: {branchStock.available_qty} {product?.base_uom ?? "unit"} available ·
            Min. reorder: {branchStock.min_reorder_level} · Avg cost:{" "}
            {formatIdr(branchStock.avg_unit_cost)}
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
        qty={line.ordered_qty}
        unitPrice={line.unit_price}
        onProductChange={(productId) => onProductChange(line.key, productId)}
        onUomChange={(uom_name) => onUpdate(line.key, { uom_name })}
        onQtyChange={(ordered_qty) => onUpdate(line.key, { ordered_qty })}
        onUnitPriceChange={(unit_price) => onUpdate(line.key, { unit_price })}
      />

      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-12 sm:items-center">
        <ErpFormField
          htmlFor={`${idPrefix}-line-tax-${line.key}`}
          label="Tax / PPN"
          size="compact"
          labelTone="muted"
          className="sm:col-span-3"
        >
          <ErpTaxRateSelect
            id={`${idPrefix}-line-tax-${line.key}`}
            name={`${idPrefix}_tax_${line.key}`}
            taxRate={taxRate}
            onChange={(tax_rate) => onUpdate(line.key, { tax_rate })}
          />
        </ErpFormField>

        {showLineNotes ? (
          <ErpFormField
            htmlFor={`${idPrefix}-line-notes-${line.key}`}
            label="Item Notes (optional)"
            size="compact"
            labelTone="muted"
            className="sm:col-span-9"
          >
            <ErpInput
              id={`${idPrefix}-line-notes-${line.key}`}
              name={`${idPrefix}_notes_${line.key}`}
              type="text"
              sizeVariant="compact"
              maxLength={300}
              placeholder="Specifications, brand, or special instructions for this item"
              value={line.notes}
              onChange={(e) => onUpdate(line.key, { notes: e.target.value })}
            />
          </ErpFormField>
        ) : null}
      </div>
    </ErpLineItemRowShell>
  );
}
