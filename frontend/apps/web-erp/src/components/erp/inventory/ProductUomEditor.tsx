"use client";

import { Layers, Plus, Trash2 } from "lucide-react";
import { MAX_ALT_UOMS, type UomConversionRow } from "./productFormTypes";

interface ProductUomEditorProps {
  uoms: UomConversionRow[];
  baseUom: string;
  disabled?: boolean;
  onAdd: () => void;
  onUpdate: (key: string, patch: Partial<UomConversionRow>) => void;
  onRemove: (key: string) => void;
}

export function ProductUomEditor({
  uoms,
  baseUom,
  disabled = false,
  onAdd,
  onUpdate,
  onRemove,
}: ProductUomEditorProps) {
  const normalizedBase = baseUom.trim() || "Pcs";

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-accent" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold text-ink">Multi-UoM Conversions (Optional)</h2>
            <p className="text-[11px] text-muted">
              Alternative packaging units (e.g. 1 Box = 12 {normalizedBase}). Max {MAX_ALT_UOMS} units.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled || uoms.length >= MAX_ALT_UOMS}
          onClick={onAdd}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-3 py-1.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2 disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add UoM</span>
        </button>
      </div>

      {uoms.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-bg/50 p-4 text-center text-xs text-muted">
          No alternative units added. This product uses only base UoM{" "}
          <span className="font-mono font-semibold text-ink">{normalizedBase}</span>.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {uoms.map((row, idx) => (
            <div key={row.key} className="rounded-xl border border-line bg-bg/60 p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-accent">
                  Alt UoM #{idx + 1}
                  {row.uom_name.trim() && Number(row.conversion_to_base) > 0
                    ? ` · 1 ${row.uom_name.trim()} = ${row.conversion_to_base} ${normalizedBase}`
                    : ""}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRemove(row.key)}
                  aria-label={`Remove UoM row ${idx + 1}`}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted transition hover:bg-danger-soft hover:text-danger-ink"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  <span>Remove</span>
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label htmlFor={`${row.key}-name`} className="block text-[11px] font-medium text-muted">
                    UoM Name *
                  </label>
                  <input
                    id={`${row.key}-name`}
                    autoComplete="off"
                    maxLength={30}
                    placeholder="Box / Carton"
                    value={row.uom_name}
                    onChange={(e) => onUpdate(row.key, { uom_name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-ink"
                  />
                </div>
                <div>
                  <label htmlFor={`${row.key}-conv`} className="block text-[11px] font-medium text-muted">
                    Qty in {normalizedBase} *
                  </label>
                  <input
                    id={`${row.key}-conv`}
                    type="number"
                    min="0.0001"
                    step="any"
                    autoComplete="off"
                    placeholder="12"
                    value={row.conversion_to_base}
                    onChange={(e) => onUpdate(row.key, { conversion_to_base: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 font-mono text-xs text-ink"
                  />
                </div>
                <div>
                  <label htmlFor={`${row.key}-barcode`} className="block text-[11px] font-medium text-muted">
                    UoM Barcode
                  </label>
                  <input
                    id={`${row.key}-barcode`}
                    autoComplete="off"
                    maxLength={100}
                    placeholder="Optional"
                    value={row.barcode}
                    onChange={(e) => onUpdate(row.key, { barcode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 font-mono text-xs text-ink"
                  />
                </div>
                <div>
                  <label htmlFor={`${row.key}-price`} className="block text-[11px] font-medium text-muted">
                    Sell Price Override
                  </label>
                  <input
                    id={`${row.key}-price`}
                    type="number"
                    min="0"
                    step="100"
                    autoComplete="off"
                    placeholder="Default"
                    value={row.sell_price_override}
                    onChange={(e) => onUpdate(row.key, { sell_price_override: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 font-mono text-xs text-ink"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
