"use client";

import type { ProductDto } from "@japra/api-contract";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpEmptyProductCatalogCallout,
  ErpLineItemRowShell,
  ErpLineItemsEditorShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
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
    <ErpLineItemsEditorShell
      variant="sheet"
      title="RFQ Items"
      description="Define SKUs, quantities, and optional internal target unit prices."
      addLabel="Add Item"
      addDisabled={disabled || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, idx) => (
        <ErpLineItemRowShell
          key={line.key}
          variant="sheet"
          itemLabel={`Line #${idx + 1}`}
          canRemove={lines.length > 1}
          disabled={disabled}
          removeAriaLabel={`Remove line ${idx + 1}`}
          onRemove={() => onRemoveLine(line.key)}
        >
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
        </ErpLineItemRowShell>
      ))}
    </ErpLineItemsEditorShell>
  );
}
