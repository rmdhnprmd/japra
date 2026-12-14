"use client";

import type { ProductDto } from "@japra/api-contract";
import { Plus, Trash2 } from "lucide-react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyProductCatalogCallout } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";
import type { DraftRfqLineState } from "./rfqUtils";

interface RfqLineItemsEditorProps {
  idPrefix: string;
  lines: DraftRfqLineState[];
  products: ProductDto[];
  disabled?: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftRfqLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function RfqLineItemsEditor({
  idPrefix,
  lines,
  products,
  disabled = false,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: RfqLineItemsEditorProps) {
  if (products.length === 0) {
    return (
      <ErpSplitFormSection
        title="RFQ Items"
        description="Define SKUs, quantities, and optional target prices."
      >
        <ErpEmptyProductCatalogCallout />
      </ErpSplitFormSection>
    );
  }

  return (
    <ErpSplitFormSection
      title="RFQ Items"
      description="Define SKUs, quantities, and optional internal target unit prices."
      actions={
        <ErpButton
          type="button"
          variant="secondary"
          size="sm"
          rounded="lg"
          disabled={disabled || lines.length >= 100}
          onClick={onAddLine}
          className="gap-1"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add Item</span>
        </ErpButton>
      }
    >
      <div className="space-y-3">
        {lines.map((line, idx) => (
          <div
            key={line.key}
            className="rounded-xl border border-line bg-bg/40 p-3.5"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium text-muted">
                Line #{idx + 1}
              </span>
              {lines.length > 1 ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRemoveLine(line.key)}
                  className="text-muted transition hover:text-danger-ink disabled:opacity-40"
                  aria-label={`Remove line ${idx + 1}`}
                >
                  <Trash2 className="size-3.5" />
                </button>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <ErpFormField htmlFor={`${idPrefix}-prod-${line.key}`} label="SKU / Product">
                  <ErpSelect
                    id={`${idPrefix}-prod-${line.key}`}
                    noMargin
                    disabled={disabled}
                    value={line.product_id}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      const avg = resolveBranchStock(prod, undefined)?.avg_unit_cost;
                      onUpdateLine(line.key, {
                        product_id: e.target.value,
                        target_unit_price:
                          avg && avg > 0
                            ? String(Math.round(avg))
                            : line.target_unit_price,
                      });
                    }}
                    className="mt-1 h-9 bg-surface text-xs"
                  >
                    <option value="">Select SKU...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name}
                      </option>
                    ))}
                  </ErpSelect>
                </ErpFormField>
              </div>

              <div className="sm:col-span-3">
                <ErpFormField htmlFor={`${idPrefix}-qty-${line.key}`} label="Qty Requested">
                  <ErpInput
                    id={`${idPrefix}-qty-${line.key}`}
                    type="number"
                    step="any"
                    min="0.0001"
                    noMargin
                    disabled={disabled}
                    value={line.qty_requested}
                    onChange={(e) =>
                      onUpdateLine(line.key, { qty_requested: e.target.value })
                    }
                    className="mt-1 h-9 bg-surface text-xs"
                  />
                </ErpFormField>
              </div>

              <div className="sm:col-span-3">
                <ErpFormField
                  htmlFor={`${idPrefix}-target-${line.key}`}
                  label="Target Price"
                >
                  <ErpInput
                    id={`${idPrefix}-target-${line.key}`}
                    type="number"
                    step="any"
                    min="0"
                    noMargin
                    disabled={disabled}
                    placeholder="Optional"
                    value={line.target_unit_price}
                    onChange={(e) =>
                      onUpdateLine(line.key, { target_unit_price: e.target.value })
                    }
                    className="mt-1 h-9 bg-surface text-xs"
                  />
                </ErpFormField>
              </div>
            </div>
          </div>
        ))}
      </div>
    </ErpSplitFormSection>
  );
}
