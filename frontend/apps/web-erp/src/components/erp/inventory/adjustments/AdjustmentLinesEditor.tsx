"use client";

import type {
  InventoryBatchRecord,
  ProductDto,
  WarehouseBinRecord,
} from "@japra/api-contract";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpEmptyProductCatalogCallout,
  ErpLineItemRowShell,
  ErpLineItemsEditorShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { cn } from "@/lib/utils";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import {
  type AdjustmentDirection,
  type AdjustmentDraftLineState,
  MAX_ADJUSTMENT_LINES,
  evaluateAdjustmentLine,
} from "./createAdjustmentFormUtils";

interface AdjustmentLinesEditorProps {
  lines: AdjustmentDraftLineState[];
  products: ProductDto[];
  productMap: Map<string, ProductDto>;
  batches?: InventoryBatchRecord[];
  bins?: WarehouseBinRecord[];
  branchId: string;
  direction: AdjustmentDirection;
  submitting: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<AdjustmentDraftLineState>) => void;
  onRemoveLine: (key: string) => void;
}

const SECTION_TITLE = "Adjusted SKUs";

export function AdjustmentLinesEditor({
  lines,
  products,
  productMap,
  batches = [],
  bins = [],
  branchId,
  direction,
  submitting,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: AdjustmentLinesEditorProps) {
  const description =
    direction === "positive"
      ? "Enter positive found quantities to increase branch stock."
      : "Enter positive write-off quantities; the system deducts stock and posts GL automatically upon approval.";

  if (products.length === 0) {
    return (
      <ErpSplitFormSection title={SECTION_TITLE} description={description}>
        <ErpEmptyProductCatalogCallout />
      </ErpSplitFormSection>
    );
  }

  return (
    <ErpLineItemsEditorShell
      variant="sheet"
      title={`${SECTION_TITLE} (${lines.length})`}
      description={description}
      addLabel="Add SKU"
      addDisabled={submitting || lines.length >= MAX_ADJUSTMENT_LINES}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => {
        const product = line.product_id ? productMap.get(line.product_id) : undefined;
        const { onHandQty, avgUnitCost, qty, projectedQty, lineImpactAbs, exceedsStock } =
          evaluateAdjustmentLine(line, product, branchId, direction);
        const canRemove = lines.length > 1;

        const headerMeta = product ? (
          <span className="font-mono text-[10.5px] text-muted tabular-nums">
            <span className={cn(exceedsStock && "font-medium text-warning-ink")}>
              On Hand: {formatGroupedNumber(onHandQty)} {product.base_uom}
              {qty > 0
                ? ` → ${formatGroupedNumber(Math.max(0, projectedQty))} ${product.base_uom}`
                : ""}
              {exceedsStock ? " · Exceeds stock" : ""}
            </span>
            <span> · MAC {formatIdr(avgUnitCost)}</span>
          </span>
        ) : null;

        return (
          <ErpLineItemRowShell
            key={line.key}
            variant="sheet"
            itemLabel={`SKU ${String(index + 1).padStart(2, "0")}`}
            headerMeta={headerMeta}
            lineTotal={product && lineImpactAbs > 0 ? lineImpactAbs : undefined}
            canRemove={canRemove}
            disabled={submitting}
            removeAriaLabel={`Remove adjustment item ${index + 1}`}
            removeTitle={!canRemove ? "At least one SKU line is required" : "Remove SKU"}
            onRemove={() => onRemoveLine(line.key)}
          >
            <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
              <ErpFormField
                htmlFor={`${line.key}-product`}
                label="SKU / Product"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-6"
              >
                <ErpSelect
                  id={`${line.key}-product`}
                  name={`lines[${index}].product_id`}
                  required
                  disabled={submitting}
                  value={line.product_id}
                  onChange={(e) =>
                    onUpdateLine(line.key, { product_id: e.target.value })
                  }
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                >
                  <option value="">Select tracked product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({p.base_uom})
                    </option>
                  ))}
                </ErpSelect>
              </ErpFormField>

              <ErpFormField
                htmlFor={`${line.key}-qty`}
                label={`${direction === "positive" ? "Found Qty (+)" : "Write-off Qty (−)"}${product ? ` (${product.base_uom})` : ""}`}
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-3"
              >
                <ErpInput
                  id={`${line.key}-qty`}
                  name={`lines[${index}].qty`}
                  mono
                  autoComplete="off"
                  type="number"
                  min="0.0001"
                  step="any"
                  required
                  disabled={submitting}
                  value={line.qty}
                  onChange={(e) =>
                    onUpdateLine(line.key, { qty: e.target.value })
                  }
                  className={cn(
                    ERP_SHEET_LINE_CONTROL_CLASS,
                    "tabular-nums",
                    exceedsStock && "border-warning focus:border-warning",
                  )}
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`${line.key}-notes`}
                label="Line Note"
                size="compact"
                labelTone="muted"
                className="sm:col-span-3"
              >
                <ErpInput
                  id={`${line.key}-notes`}
                  name={`lines[${index}].notes`}
                  autoComplete="off"
                  maxLength={300}
                  disabled={submitting}
                  placeholder="Optional"
                  value={line.notes}
                  onChange={(e) =>
                    onUpdateLine(line.key, { notes: e.target.value })
                  }
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                />
              </ErpFormField>
            </div>

            {line.product_id &&
            (product?.track_batches ||
              product?.use_bins ||
              batches.some((b) => b.product_id === line.product_id) ||
              bins.length > 0) ? (
              <div className="mt-2.5 grid gap-3 border-t border-line/50 pt-2.5 sm:grid-cols-12">
                {direction === "positive" ? (
                  <>
                    <ErpFormField
                      htmlFor={`${line.key}-batch-no`}
                      label="Batch / Lot No."
                      size="compact"
                      labelTone="muted"
                      className="sm:col-span-4"
                    >
                      <ErpInput
                        id={`${line.key}-batch-no`}
                        sizeVariant="compact"
                        noMargin
                        mono
                        disabled={submitting}
                        placeholder="e.g., LOT-ADJ-01"
                        value={line.batch_number ?? ""}
                        onChange={(e) =>
                          onUpdateLine(line.key, { batch_number: e.target.value })
                        }
                        className={ERP_SHEET_LINE_CONTROL_CLASS}
                      />
                    </ErpFormField>
                    <ErpFormField
                      htmlFor={`${line.key}-expiry`}
                      label="Expiry Date"
                      size="compact"
                      labelTone="muted"
                      className="sm:col-span-4"
                    >
                      <ErpInput
                        id={`${line.key}-expiry`}
                        type="date"
                        sizeVariant="compact"
                        noMargin
                        disabled={submitting}
                        value={line.expiry_date ?? ""}
                        onChange={(e) =>
                          onUpdateLine(line.key, { expiry_date: e.target.value })
                        }
                        className={ERP_SHEET_LINE_CONTROL_CLASS}
                      />
                    </ErpFormField>
                  </>
                ) : (
                  <ErpFormField
                    htmlFor={`${line.key}-batch-select`}
                    label="Source Batch (FEFO default)"
                    size="compact"
                    labelTone="muted"
                    className="sm:col-span-8"
                  >
                    <ErpSelect
                      id={`${line.key}-batch-select`}
                      disabled={submitting}
                      value={line.batch_id ?? ""}
                      onChange={(e) =>
                        onUpdateLine(line.key, { batch_id: e.target.value })
                      }
                      className={ERP_SHEET_LINE_CONTROL_CLASS}
                    >
                      <option value="">Auto FEFO</option>
                      {batches
                        .filter((b) => b.product_id === line.product_id)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.batch_number} · Qty {b.qty_on_hand}
                            {b.expiry_date ? ` · Exp ${b.expiry_date}` : ""}
                          </option>
                        ))}
                    </ErpSelect>
                  </ErpFormField>
                )}

                <ErpFormField
                  htmlFor={`${line.key}-bin`}
                  label="Warehouse Bin"
                  size="compact"
                  labelTone="muted"
                  className="sm:col-span-4"
                >
                  <ErpSelect
                    id={`${line.key}-bin`}
                    disabled={submitting}
                    value={line.bin_id ?? ""}
                    onChange={(e) => onUpdateLine(line.key, { bin_id: e.target.value })}
                    className={ERP_SHEET_LINE_CONTROL_CLASS}
                  >
                    <option value="">{bins.length > 0 ? "Select bin (optional)..." : "No active bins"}</option>
                    {bins.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bin_code} — {b.name}
                      </option>
                    ))}
                  </ErpSelect>
                </ErpFormField>
              </div>
            ) : null}
          </ErpLineItemRowShell>
        );
      })}
    </ErpLineItemsEditorShell>
  );
}
