"use client";

import type { ProjectSummaryDto } from "@japra/api-contract";
import { ErpFormField, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { computeSimpleLineAmounts } from "@/components/erp/shared/line-items/lineItemUtils";
import { cn } from "@/lib/utils";
import type { DraftBillLineState, SupplierBillLineCategory } from "./supplierBillLineUtils";

interface SupplierBillLineItemRowProps {
  line: DraftBillLineState;
  index: number;
  idPrefix: string;
  projects?: ProjectSummaryDto[];
  canRemove: boolean;
  disabled: boolean;
  variant?: "card" | "sheet";
  onUpdate: (key: string, patch: Partial<DraftBillLineState>) => void;
  onRemove: (key: string) => void;
}

export function SupplierBillLineItemRow({
  line,
  index,
  idPrefix,
  projects = [],
  canRemove,
  disabled,
  variant = "card",
  onUpdate,
  onRemove,
}: SupplierBillLineItemRowProps) {
  const { taxRate, lineTotal } = computeSimpleLineAmounts(
    line.qty,
    line.unit_price,
    line.tax_rate,
  );
  const isSheet = variant === "sheet";
  const controlClass = isSheet ? ERP_SHEET_LINE_CONTROL_CLASS : undefined;

  return (
    <ErpLineItemRowShell
      variant={variant}
      itemLabel={`Line #${index + 1}`}
      headerMeta={
        isSheet && line.purchase_order_line_id ? (
          <span className="text-[11px] text-muted">Linked to PO</span>
        ) : undefined
      }
      lineTotal={lineTotal}
      canRemove={canRemove}
      disabled={disabled}
      removeAriaLabel={`Remove line ${index + 1}`}
      onRemove={() => onRemove(line.key)}
    >
      <div className={cn("grid sm:grid-cols-12 sm:items-end", isSheet ? "gap-3" : "gap-2.5")}>
        <ErpFormField
          htmlFor={`${idPrefix}-desc-${line.key}`}
          label="Description"
          required
          size="compact"
          labelTone="muted"
          className="sm:col-span-5"
        >
          <ErpInput
            id={`${idPrefix}-desc-${line.key}`}
            name={`${idPrefix}_desc_${line.key}`}
            required
            disabled={disabled}
            maxLength={255}
            placeholder="Item or service description on invoice"
            value={line.description}
            onChange={(e) => onUpdate(line.key, { description: e.target.value })}
            className={controlClass}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-qty-${line.key}`}
          label="Qty"
          required
          size="compact"
          labelTone="muted"
          className="sm:col-span-2"
        >
          <ErpInput
            id={`${idPrefix}-qty-${line.key}`}
            name={`${idPrefix}_qty_${line.key}`}
            type="number"
            min="0.01"
            step="0.01"
            required
            disabled={disabled}
            mono
            value={line.qty}
            onChange={(e) => onUpdate(line.key, { qty: e.target.value })}
            className={cn(controlClass, isSheet && "tabular-nums")}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-price-${line.key}`}
          label="Unit Price (IDR)"
          required
          size="compact"
          labelTone="muted"
          className="sm:col-span-3"
        >
          <ErpInput
            id={`${idPrefix}-price-${line.key}`}
            name={`${idPrefix}_price_${line.key}`}
            type="number"
            min="1"
            step="1"
            required
            disabled={disabled}
            mono
            value={line.unit_price}
            onChange={(e) => onUpdate(line.key, { unit_price: e.target.value })}
            className={cn(controlClass, isSheet && "tabular-nums")}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-tax-${line.key}`}
          label="PPN"
          size="compact"
          labelTone="muted"
          className="sm:col-span-2"
        >
          <ErpTaxRateSelect
            id={`${idPrefix}-tax-${line.key}`}
            name={`${idPrefix}_tax_${line.key}`}
            taxRate={taxRate}
            disabled={disabled}
            compact={false}
            customSuffix="(Custom)"
            onChange={(tax_rate) => onUpdate(line.key, { tax_rate })}
            className={controlClass}
          />
        </ErpFormField>
      </div>
      <div className={cn("mt-2.5 grid sm:grid-cols-12 sm:items-end", isSheet ? "gap-3" : "gap-2.5")}>
        <ErpFormField
          htmlFor={`${idPrefix}-cat-${line.key}`}
          label="Category"
          size="compact"
          labelTone="muted"
          className="sm:col-span-4"
        >
          <ErpSelect
            id={`${idPrefix}-cat-${line.key}`}
            disabled={disabled}
            noMargin
            value={line.line_category}
            onChange={(e) => {
              const cat = e.target.value as SupplierBillLineCategory;
              onUpdate(line.key, {
                line_category: cat,
                is_asset_capex: cat === "ASSET_CAPEX",
                capex_asset_coa_code: cat === "ASSET_CAPEX" ? (line.capex_asset_coa_code || "1501") : "",
              });
            }}
            className={controlClass}
          >
            <option value="INVENTORY">Inventory / Goods</option>
            <option value="EXPENSE">Operating Expense</option>
            <option value="ASSET_CAPEX">Asset CapEx (Auto-Capitalize)</option>
          </ErpSelect>
        </ErpFormField>

        {line.line_category === "ASSET_CAPEX" ? (
          <ErpFormField
            htmlFor={`${idPrefix}-capex-coa-${line.key}`}
            label="CapEx Asset COA"
            size="compact"
            labelTone="muted"
            className="sm:col-span-3"
          >
            <ErpInput
              id={`${idPrefix}-capex-coa-${line.key}`}
              disabled={disabled}
              maxLength={30}
              placeholder="1501"
              value={line.capex_asset_coa_code}
              onChange={(e) => onUpdate(line.key, { capex_asset_coa_code: e.target.value })}
              className={controlClass}
            />
          </ErpFormField>
        ) : null}

        {projects.length > 0 ? (
          <ErpFormField
            htmlFor={`${idPrefix}-proj-${line.key}`}
            label="Line Project (optional)"
            size="compact"
            labelTone="muted"
            className="sm:col-span-5"
          >
            <ErpSelect
              id={`${idPrefix}-proj-${line.key}`}
              disabled={disabled}
              noMargin
              value={line.project_id ?? ""}
              onChange={(e) => onUpdate(line.key, { project_id: e.target.value })}
              className={controlClass}
            >
              <option value="">— Use Header Project —</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} · {p.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}
      </div>
    </ErpLineItemRowShell>
  );
}
