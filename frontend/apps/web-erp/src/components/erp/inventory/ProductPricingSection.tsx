"use client";

import { Tag } from "lucide-react";
import { TAX_OPTIONS, type ProductFormValues } from "./productFormTypes";

interface ProductPricingSectionProps {
  idPrefix: string;
  mode: "create" | "edit";
  values: ProductFormValues;
  disabled?: boolean;
  branchSlot?: React.ReactNode;
  onChange: (patch: Partial<ProductFormValues>) => void;
}

export function ProductPricingSection({
  idPrefix,
  mode,
  values,
  disabled = false,
  branchSlot,
  onChange,
}: ProductPricingSectionProps) {
  const normalizedBaseUom = values.baseUom.trim() || "Pcs";

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center gap-2 border-b border-line pb-3">
        <Tag className="size-4 text-accent" aria-hidden />
        <div>
          <h2 className="text-sm font-semibold text-ink">Pricing, Tax &amp; Branch Stock</h2>
          <p className="text-[11px] text-muted">
            Configure base unit, sell price, PPN tax rate, reorder threshold, and rack location.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {mode === "edit" ? branchSlot : null}

        <div>
          <label htmlFor={`${idPrefix}-uom`} className="block text-xs font-medium text-ink">
            Base UoM *
          </label>
          <input
            id={`${idPrefix}-uom`}
            name="base_uom"
            autoComplete="off"
            required
            disabled={disabled}
            maxLength={30}
            placeholder="Pcs / Cup / Pack"
            value={values.baseUom}
            onChange={(e) => onChange({ baseUom: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-price`} className="block text-xs font-medium text-ink">
            Default Sell Price (IDR) *
          </label>
          <input
            id={`${idPrefix}-price`}
            name="default_sell_price"
            type="number"
            min="0"
            step="100"
            required
            disabled={disabled}
            value={values.sellPrice}
            onChange={(e) => onChange({ sellPrice: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-tax`} className="block text-xs font-medium text-ink">
            Default Tax Rate (PPN)
          </label>
          <select
            id={`${idPrefix}-tax`}
            name="tax_rate"
            disabled={disabled}
            value={values.taxRate}
            onChange={(e) => onChange({ taxRate: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          >
            {TAX_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {mode === "edit" ? (
          <div>
            <label htmlFor={`${idPrefix}-branch-price`} className="block text-xs font-medium text-ink">
              Branch Sell Price Override (Optional)
            </label>
            <input
              id={`${idPrefix}-branch-price`}
              name="branch_sell_price_override"
              type="number"
              min="0"
              step="100"
              disabled={disabled}
              placeholder="Use default sell price"
              value={values.branchSellPriceOverride}
              onChange={(e) => onChange({ branchSellPriceOverride: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
            />
          </div>
        ) : null}

        <div>
          <label htmlFor={`${idPrefix}-reorder`} className="block text-xs font-medium text-ink">
            Min Reorder Level ({normalizedBaseUom})
          </label>
          <input
            id={`${idPrefix}-reorder`}
            name="min_reorder_level"
            type="number"
            min="0"
            step="1"
            disabled={disabled}
            value={values.reorderLevel}
            onChange={(e) => onChange({ reorderLevel: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-rack`} className="block text-xs font-medium text-ink">
            Rack / Bin Location (Optional)
          </label>
          <input
            id={`${idPrefix}-rack`}
            name="rack_location"
            autoComplete="off"
            disabled={disabled}
            maxLength={60}
            placeholder="e.g., A-01-R2"
            value={values.rackLocation}
            onChange={(e) => onChange({ rackLocation: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefix}-stock-tracked`}
            className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-bg/60 p-3 text-xs"
          >
            <input
              id={`${idPrefix}-stock-tracked`}
              name="is_stock_tracked"
              type="checkbox"
              disabled={disabled}
              checked={values.isStockTracked}
              onChange={(e) => onChange({ isStockTracked: e.target.checked })}
              className="mt-0.5 size-4 rounded border-line-strong accent-accent"
            />
            <span>
              <span className="block font-medium text-ink">
                Track stock quantity &amp; PSAK 202 Moving Average
              </span>
              <span className="mt-0.5 block text-[11px] text-muted">
                Uncheck only for services or non-physical items that bypass stock movements.
              </span>
            </span>
          </label>
        </div>
      </div>
    </section>
  );
}
