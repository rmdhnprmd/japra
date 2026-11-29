"use client";

import { Tag } from "lucide-react";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/ErpFormPrimitives";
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
    <ErpFormSectionCard
      icon={Tag}
      title="Pricing, Tax & Branch Stock"
      description="Configure base unit, sell price, PPN tax rate, reorder threshold, and rack location."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {mode === "edit" ? branchSlot : null}

        <ErpFormField htmlFor={`${idPrefix}-uom`} label="Base UoM" required>
          <ErpInput
            id={`${idPrefix}-uom`}
            name="base_uom"
            autoComplete="off"
            required
            disabled={disabled}
            maxLength={30}
            placeholder="Pcs / Cup / Pack"
            value={values.baseUom}
            onChange={(e) => onChange({ baseUom: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField htmlFor={`${idPrefix}-price`} label="Default Sell Price (IDR)" required>
          <ErpInput
            id={`${idPrefix}-price`}
            name="default_sell_price"
            type="number"
            min="0"
            step="100"
            required
            mono
            disabled={disabled}
            value={values.sellPrice}
            onChange={(e) => onChange({ sellPrice: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField htmlFor={`${idPrefix}-tax`} label="Default Tax Rate (PPN)">
          <ErpSelect
            id={`${idPrefix}-tax`}
            name="tax_rate"
            disabled={disabled}
            value={values.taxRate}
            onChange={(e) => onChange({ taxRate: e.target.value })}
          >
            {TAX_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        {mode === "edit" ? (
          <ErpFormField
            htmlFor={`${idPrefix}-branch-price`}
            label="Branch Sell Price Override (Optional)"
          >
            <ErpInput
              id={`${idPrefix}-branch-price`}
              name="branch_sell_price_override"
              type="number"
              min="0"
              step="100"
              mono
              disabled={disabled}
              placeholder="Use default sell price"
              value={values.branchSellPriceOverride}
              onChange={(e) => onChange({ branchSellPriceOverride: e.target.value })}
            />
          </ErpFormField>
        ) : null}

        <ErpFormField
          htmlFor={`${idPrefix}-reorder`}
          label={`Min Reorder Level (${normalizedBaseUom})`}
        >
          <ErpInput
            id={`${idPrefix}-reorder`}
            name="min_reorder_level"
            type="number"
            min="0"
            step="1"
            mono
            disabled={disabled}
            value={values.reorderLevel}
            onChange={(e) => onChange({ reorderLevel: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-rack`}
          label="Rack / Bin Location (Optional)"
        >
          <ErpInput
            id={`${idPrefix}-rack`}
            name="rack_location"
            autoComplete="off"
            mono
            disabled={disabled}
            maxLength={60}
            placeholder="e.g., A-01-R2"
            value={values.rackLocation}
            onChange={(e) => onChange({ rackLocation: e.target.value })}
          />
        </ErpFormField>

        <div className="sm:col-span-2">
          <ErpCheckboxField
            id={`${idPrefix}-stock-tracked`}
            name="is_stock_tracked"
            disabled={disabled}
            checked={values.isStockTracked}
            onChange={(e) => onChange({ isStockTracked: e.target.checked })}
            boxed
            alignTop
            className="size-4"
            labelClassName="cursor-pointer rounded-xl bg-bg/60 p-3"
            label={
              <span className="font-medium">
                Track stock quantity &amp; PSAK 202 Moving Average
              </span>
            }
            description="Uncheck only for services or non-physical items that bypass stock movements."
          />
        </div>
      </div>
    </ErpFormSectionCard>
  );
}
