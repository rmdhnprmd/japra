"use client";

import type { ProductDto, SupplierDto } from "@japra/api-contract";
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
import type { DraftPrLineState } from "./prUtils";

interface RequisitionLineItemsEditorProps {
  idPrefix: string;
  lines: DraftPrLineState[];
  products: ProductDto[];
  suppliers: SupplierDto[];
  disabled?: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftPrLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function RequisitionLineItemsEditor({
  idPrefix,
  lines,
  products,
  suppliers,
  disabled = false,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: RequisitionLineItemsEditorProps) {
  if (products.length === 0) {
    return (
      <ErpSplitFormSection
        title="Requested Items"
        description="Add 1–100 SKUs, requested quantities, estimated unit price, and optional preferred supplier."
      >
        <ErpEmptyProductCatalogCallout />
      </ErpSplitFormSection>
    );
  }

  return (
    <ErpLineItemsEditorShell
      variant="sheet"
      title="Requested Items"
      description="Add 1–100 SKUs, requested quantities, estimated unit price, and optional preferred supplier."
      addLabel="Add Item"
      addDisabled={disabled || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, idx) => {
        const product = products.find((p) => p.id === line.product_id);
        const lineTotal =
          Math.max(0, Number(line.qty_requested) || 0) *
          Math.max(0, Number(line.estimated_unit_price) || 0);

        return (
          <ErpLineItemRowShell
            key={line.key}
            variant="sheet"
            itemLabel={`Item #${idx + 1}`}
            headerMeta={
              product?.base_uom ? (
                <span className="font-mono text-[11px] text-muted">
                  Base UoM: {product.base_uom}
                </span>
              ) : undefined
            }
            lineTotal={lineTotal}
            canRemove={lines.length > 1}
            disabled={disabled}
            removeAriaLabel={`Remove item ${idx + 1}`}
            onRemove={() => onRemoveLine(line.key)}
            footer={
              <ErpInput
                type="text"
                noMargin
                disabled={disabled}
                maxLength={300}
                placeholder="Optional item specification or brand preference..."
                value={line.notes}
                onChange={(e) => onUpdateLine(line.key, { notes: e.target.value })}
                className="mt-2.5 h-8 bg-surface text-xs"
              />
            }
          >
            <div className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <ErpFormField htmlFor={`${idPrefix}-prod-${line.key}`} label="SKU / Product">
                    <ErpSelect
                      id={`${idPrefix}-prod-${line.key}`}
                      noMargin
                      disabled={disabled}
                      value={line.product_id}
                      onChange={(e) => {
                        const selected = products.find((p) => p.id === e.target.value);
                        const avg = resolveBranchStock(selected, undefined)?.avg_unit_cost;
                        onUpdateLine(line.key, {
                          product_id: e.target.value,
                          estimated_unit_price:
                            avg && avg > 0 ? String(Math.round(avg)) : line.estimated_unit_price,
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

                <div className="sm:col-span-2">
                  <ErpFormField htmlFor={`${idPrefix}-qty-${line.key}`} label="Qty">
                    <ErpInput
                      id={`${idPrefix}-qty-${line.key}`}
                      type="number"
                      step="any"
                      min="0.0001"
                      noMargin
                      disabled={disabled}
                      value={line.qty_requested}
                      onChange={(e) => onUpdateLine(line.key, { qty_requested: e.target.value })}
                      className="mt-1 h-9 bg-surface text-xs"
                    />
                  </ErpFormField>
                </div>

                <div className="sm:col-span-2">
                  <ErpFormField htmlFor={`${idPrefix}-price-${line.key}`} label="Est. Price">
                    <ErpInput
                      id={`${idPrefix}-price-${line.key}`}
                      type="number"
                      step="any"
                      min="0"
                      noMargin
                      disabled={disabled}
                      value={line.estimated_unit_price}
                      onChange={(e) =>
                        onUpdateLine(line.key, { estimated_unit_price: e.target.value })
                      }
                      className="mt-1 h-9 bg-surface text-xs"
                    />
                  </ErpFormField>
                </div>

                <div className="sm:col-span-3">
                  <ErpFormField htmlFor={`${idPrefix}-sup-${line.key}`} label="Preferred Supplier">
                    <ErpSelect id={`${idPrefix}-sup-${line.key}`} noMargin disabled={disabled} value={line.preferred_supplier_id} onChange={(e) => onUpdateLine(line.key, { preferred_supplier_id: e.target.value })} className="mt-1 h-9 bg-surface text-xs">
                      <option value="">Optional...</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </ErpSelect>
                  </ErpFormField>
                </div>
            </div>
          </ErpLineItemRowShell>
        );
      })}
    </ErpLineItemsEditorShell>
  );
}
