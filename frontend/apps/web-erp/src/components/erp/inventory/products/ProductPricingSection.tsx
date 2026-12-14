"use client";

import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTaxRateSelect } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { cn } from "@/lib/utils";
import { type ProductFormValues } from "./productFormTypes";

interface ProductPricingSectionProps {
  idPrefix: string;
  mode: "create" | "edit";
  values: ProductFormValues;
  disabled?: boolean;
  sectionClassName?: string;
  branchSlot?: React.ReactNode;
  onChange: (patch: Partial<ProductFormValues>) => void;
}

export function ProductPricingSection({
  idPrefix,
  mode,
  values,
  disabled = false,
  sectionClassName,
  branchSlot,
  onChange,
}: ProductPricingSectionProps) {
  const isEdit = mode === "edit";
  const normalizedBaseUom = values.baseUom.trim() || "Pcs";
  const stockMetaDimmed = !values.isStockTracked;

  return (
    <ErpSplitFormSection
      title={isEdit ? "Pricing, Tax & Branch Stock" : "Pricing, Tax & Stock Rules"}
      description={
        isEdit
          ? "Base unit, sell price, PPN rate, branch override, reorder threshold, and storage rack."
          : "Base unit, default sell price, PPN rate, reorder threshold, and storage rack."
      }
      className={sectionClassName}
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        {isEdit ? branchSlot : null}

        <ErpFormField htmlFor={`${idPrefix}-uom`} label="Base UoM" required>
          <ErpInput
            id={`${idPrefix}-uom`}
            name="base_uom"
            autoComplete="off"
            required
            noMargin
            disabled={disabled}
            maxLength={30}
            placeholder="Pcs / Cup / Pack"
            value={values.baseUom}
            onChange={(e) => onChange({ baseUom: e.target.value })}
            className={ERP_SPLIT_INPUT_CLASS}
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
            noMargin
            disabled={disabled}
            value={values.sellPrice}
            onChange={(e) => onChange({ sellPrice: e.target.value })}
            className={cn(ERP_SPLIT_INPUT_CLASS, "tabular-nums")}
          />
        </ErpFormField>

        <ErpFormField htmlFor={`${idPrefix}-tax`} label="Default Tax Rate (PPN)">
          <ErpTaxRateSelect
            id={`${idPrefix}-tax`}
            name="tax_rate"
            taxRate={Number(values.taxRate) || 0}
            disabled={disabled}
            compact={false}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
            onChange={(taxRate) => onChange({ taxRate })}
          />
        </ErpFormField>

        {isEdit ? (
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
              noMargin
              disabled={disabled}
              placeholder="Use default sell price"
              value={values.branchSellPriceOverride}
              onChange={(e) => onChange({ branchSellPriceOverride: e.target.value })}
              className={cn(ERP_SPLIT_INPUT_CLASS, "tabular-nums")}
            />
          </ErpFormField>
        ) : null}

        <ErpFormField
          htmlFor={`${idPrefix}-reorder`}
          label={`Min Reorder Level (${normalizedBaseUom})`}
          className={stockMetaDimmed ? "opacity-55 transition-opacity" : undefined}
        >
          <ErpInput
            id={`${idPrefix}-reorder`}
            name="min_reorder_level"
            type="number"
            min="0"
            step="1"
            mono
            noMargin
            disabled={disabled}
            value={values.reorderLevel}
            onChange={(e) => onChange({ reorderLevel: e.target.value })}
            className={cn(ERP_SPLIT_INPUT_CLASS, "tabular-nums")}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-rack`}
          label="Rack / Bin Location (Optional)"
          className={stockMetaDimmed ? "opacity-55 transition-opacity" : undefined}
        >
          <ErpInput
            id={`${idPrefix}-rack`}
            name="rack_location"
            autoComplete="off"
            mono
            noMargin
            disabled={disabled}
            maxLength={60}
            placeholder="e.g., A-01-R2"
            value={values.rackLocation}
            onChange={(e) => onChange({ rackLocation: e.target.value })}
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <div className="sm:col-span-2">
          <ErpCheckboxField
            id={`${idPrefix}-stock-tracked`}
            name="is_stock_tracked"
            disabled={disabled}
            checked={values.isStockTracked}
            onChange={(e) => onChange({ isStockTracked: e.target.checked })}
            boxed={false}
            alignTop
            className="size-4"
            labelClassName="cursor-pointer rounded-xl border border-line bg-bg/45 px-3.5 py-3 transition hover:border-line-strong/80"
            label={
              <span className="font-medium">
                Track stock quantity &amp; PSAK 202 Moving Average
              </span>
            }
            description="Uncheck only for services or non-physical items that bypass stock movements."
          />
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
