"use client";

import type { ProductDto } from "@japra/api-contract";
import { Package, Plus } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/ErpFormPrimitives";
import {
  ErpEmptyProductCatalogCallout,
  ErpLineItemRowShell,
} from "@/components/erp/shared/ErpLineItemPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";
import { MAX_TRANSFER_LINES, type TransferLineState } from "./useCreateTransferForm";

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
  return (
    <ErpFormSectionCard
      icon={Package}
      title="Transfer Line Items"
      description="Select one or more SKUs and specify the quantities requested from the origin branch."
      actions={
        <ErpButton
          variant="secondary"
          size="sm"
          disabled={submitting || products.length === 0 || lines.length >= MAX_TRANSFER_LINES}
          onClick={onAddLine}
          className="min-h-8"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add Item</span>
        </ErpButton>
      }
    >
      {products.length === 0 ? (
        <ErpEmptyProductCatalogCallout className="mt-4" />
      ) : (
        <div className="mt-4 space-y-3">
          {lines.map((line, index) => {
            const selectedProduct = line.product_id ? productMap.get(line.product_id) : undefined;
            const originStock = selectedProduct
              ? selectedProduct.stocks.find((s) => s.branch_id === originBranchId) ??
                selectedProduct.stocks[0]
              : undefined;

            return (
              <ErpLineItemRowShell
                key={line.key}
                itemLabel={`Item #${index + 1}`}
                canRemove={lines.length > 1}
                disabled={submitting}
                removeAriaLabel={`Remove transfer item ${index + 1}`}
                removeTitle="Remove item"
                onRemove={() => onRemoveLine(line.key)}
                footer={
                  selectedProduct ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                      <span>
                        Origin Available:{" "}
                        <strong className="font-mono text-ink">
                          {originStock ? originStock.available_qty : 0} {selectedProduct.base_uom}
                        </strong>
                      </span>
                      <span>
                        Avg Cost (0% Markup):{" "}
                        <strong className="font-mono text-ink">
                          {formatIdr(originStock?.avg_unit_cost ?? 0)}
                        </strong>
                      </span>
                    </div>
                  ) : null
                }
              >
                <div className="grid gap-3 sm:grid-cols-12">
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
                      sizeVariant="compact"
                      required
                      value={line.product_id}
                      onChange={(e) => onUpdateLine(line.key, { product_id: e.target.value })}
                      className="text-xs"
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
                      sizeVariant="compact"
                      mono
                      autoComplete="off"
                      type="number"
                      min="0.01"
                      step="any"
                      required
                      value={line.requested_qty}
                      onChange={(e) => onUpdateLine(line.key, { requested_qty: e.target.value })}
                      className="text-xs"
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
                      sizeVariant="compact"
                      autoComplete="off"
                      maxLength={300}
                      placeholder="Optional"
                      value={line.notes}
                      onChange={(e) => onUpdateLine(line.key, { notes: e.target.value })}
                      className="text-xs"
                    />
                  </ErpFormField>
                </div>
              </ErpLineItemRowShell>
            );
          })}
        </div>
      )}
    </ErpFormSectionCard>
  );
}