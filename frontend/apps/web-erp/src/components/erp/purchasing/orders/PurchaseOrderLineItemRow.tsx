"use client";

import type { ProductDto } from "@japra/api-contract";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
  ErpProductSkuLineFields,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import {
  computeSimpleLineAmounts,
  resolveBranchStock,
  resolveProductUomOptions,
} from "@/components/erp/shared/line-items/lineItemUtils";
import { cn } from "@/lib/utils";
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
  variant?: "card" | "sheet";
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
  variant = "card",
  onProductChange,
  onUpdate,
  onRemove,
}: PurchaseOrderLineItemRowProps) {
  const isSheet = variant === "sheet";
  const product = products.find((p) => p.id === line.product_id);
  const branchStock = resolveBranchStock(product, branchId);
  const uomOptions = resolveProductUomOptions(product, line.uom_name);
  const { taxRate, subtotal, taxAmount, lineTotal } = computeSimpleLineAmounts(
    line.ordered_qty,
    line.unit_price,
    line.tax_rate,
  );

  const productMeta =
    isSheet && branchStock ? (
      <span className="font-mono text-[10.5px] text-muted tabular-nums">
        Stock: {branchStock.available_qty} {product?.base_uom ?? "unit"} · Min{" "}
        {branchStock.min_reorder_level} · Avg {formatIdr(branchStock.avg_unit_cost)}
      </span>
    ) : undefined;

  return (
    <ErpLineItemRowShell
      variant={variant}
      itemLabel={isSheet ? `Item ${String(index + 1).padStart(2, "0")}` : `Item #${index + 1}`}
      headerMeta={productMeta}
      lineTotal={lineTotal}
      canRemove={canRemove}
      disabled={disabled}
      removeAriaLabel={`Remove item ${index + 1}`}
      removeTitle={!canRemove ? "At least one item is required" : "Remove item"}
      onRemove={() => onRemove(line.key)}
      footer={
        !isSheet && branchStock ? (
          <p className="mt-2 font-mono text-[10px] text-muted">
            Branch stock: {branchStock.available_qty} {product?.base_uom ?? "unit"} available ·
            Min. reorder: {branchStock.min_reorder_level} · Avg cost:{" "}
            {formatIdr(branchStock.avg_unit_cost)}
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
        qty={line.ordered_qty}
        unitPrice={line.unit_price}
        minPrice="1"
        onProductChange={(productId) => onProductChange(line.key, productId)}
        onUomChange={(uom_name) => onUpdate(line.key, { uom_name })}
        onQtyChange={(ordered_qty) => onUpdate(line.key, { ordered_qty })}
        onUnitPriceChange={(unit_price) => onUpdate(line.key, { unit_price })}
      />

      <div
        className={cn(
          "grid sm:grid-cols-12 sm:items-end",
          isSheet ? "mt-3 gap-3" : "mt-2.5 gap-2.5 sm:items-center",
        )}
      >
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
            compact={!isSheet}
            disabled={disabled}
            onChange={(tax_rate) => onUpdate(line.key, { tax_rate })}
            className={isSheet ? ERP_SHEET_LINE_CONTROL_CLASS : undefined}
          />
        </ErpFormField>

        {showLineNotes ? (
          <ErpFormField
            htmlFor={`${idPrefix}-line-notes-${line.key}`}
            label="Item Notes (optional)"
            size="compact"
            labelTone="muted"
            className={isSheet ? "sm:col-span-6" : "sm:col-span-9"}
          >
            <ErpInput
              id={`${idPrefix}-line-notes-${line.key}`}
              name={`${idPrefix}_notes_${line.key}`}
              type="text"
              sizeVariant={isSheet ? "default" : "compact"}
              disabled={disabled}
              maxLength={300}
              placeholder="Specifications, brand, or special instructions for this item"
              value={line.notes}
              onChange={(e) => onUpdate(line.key, { notes: e.target.value })}
              className={isSheet ? ERP_SHEET_LINE_CONTROL_CLASS : undefined}
            />
          </ErpFormField>
        ) : null}

        {isSheet ? (
          <div
            className={cn(
              "flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5 pb-2 font-mono text-[11px] text-muted tabular-nums",
              showLineNotes ? "sm:col-span-3" : "sm:col-span-9",
            )}
          >
            {lineTotal > 0 ? (
              <>
                <span>Net {formatIdr(subtotal)}</span>
                <span>PPN {formatIdr(taxAmount)}</span>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </ErpLineItemRowShell>
  );
}
