"use client";

import type { ProductDto } from "@japra/api-contract";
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
  evaluateTransferLine,
  MAX_TRANSFER_LINES,
  type TransferLineState,
} from "./useCreateTransferForm";

interface TransferLineItemsEditorProps {
  lines: TransferLineState[];
  products: ProductDto[];
  productMap: Map<string, ProductDto>;
  originBranchId: string;
  submitting: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<TransferLineState>) => void;
  onRemoveLine: (key: string) => void;
}

const SECTION_TITLE = "Transfer Line Items";
const SECTION_DESCRIPTION =
  "Select one or more SKUs and specify the quantities requested from the origin branch.";

export function TransferLineItemsEditor({
  lines,
  products,
  productMap,
  originBranchId,
  submitting,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: TransferLineItemsEditorProps) {
  if (products.length === 0) {
    return (
      <ErpSplitFormSection title={SECTION_TITLE} description={SECTION_DESCRIPTION}>
        <ErpEmptyProductCatalogCallout />
      </ErpSplitFormSection>
    );
  }

  return (
    <ErpLineItemsEditorShell
      variant="sheet"
      title={`${SECTION_TITLE} (${lines.length})`}
      description={SECTION_DESCRIPTION}
      addLabel="Add Item"
      addDisabled={submitting || products.length === 0 || lines.length >= MAX_TRANSFER_LINES}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => {
        const selectedProduct = line.product_id ? productMap.get(line.product_id) : undefined;
        const { availableQty, avgUnitCost, lineValue, exceedsStock } = evaluateTransferLine(
          line,
          selectedProduct,
          originBranchId,
        );
        const canRemove = lines.length > 1;

        const headerMeta = selectedProduct ? (
          <span className="font-mono text-[10.5px] text-muted tabular-nums">
            <span className={cn(exceedsStock && "font-medium text-warning-ink")}>
              Avail: {formatGroupedNumber(availableQty)} {selectedProduct.base_uom}
              {exceedsStock ? " · Exceeds origin stock" : ""}
            </span>
            <span> · MAC {formatIdr(avgUnitCost)}</span>
          </span>
        ) : null;

        return (
          <ErpLineItemRowShell
            key={line.key}
            variant="sheet"
            itemLabel={`Item ${String(index + 1).padStart(2, "0")}`}
            headerMeta={headerMeta}
            lineTotal={selectedProduct && lineValue > 0 ? lineValue : undefined}
            canRemove={canRemove}
            disabled={submitting}
            removeAriaLabel={`Remove transfer item ${index + 1}`}
            removeTitle={!canRemove ? "At least one item is required" : "Remove item"}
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
                  onChange={(e) => onUpdateLine(line.key, { product_id: e.target.value })}
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                >
                  <option value="">Select product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({p.base_uom})
                    </option>
                  ))}
                </ErpSelect>
              </ErpFormField>

              <ErpFormField
                htmlFor={`${line.key}-qty`}
                label={`Requested Qty ${selectedProduct ? `(${selectedProduct.base_uom})` : ""}`}
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-3"
              >
                <ErpInput
                  id={`${line.key}-qty`}
                  name={`lines[${index}].requested_qty`}
                  mono
                  autoComplete="off"
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  disabled={submitting}
                  value={line.requested_qty}
                  onChange={(e) => onUpdateLine(line.key, { requested_qty: e.target.value })}
                  className={cn(
                    ERP_SHEET_LINE_CONTROL_CLASS,
                    "tabular-nums",
                    exceedsStock && "border-warning focus:border-warning",
                  )}
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`${line.key}-notes`}
                label="Line Notes"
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
                  onChange={(e) => onUpdateLine(line.key, { notes: e.target.value })}
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                />
              </ErpFormField>
            </div>
          </ErpLineItemRowShell>
        );
      })}
    </ErpLineItemsEditorShell>
  );
}
