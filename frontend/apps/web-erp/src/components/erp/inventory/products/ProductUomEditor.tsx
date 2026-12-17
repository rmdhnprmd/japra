"use client";

import { Plus } from "lucide-react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { cn } from "@/lib/utils";
import { MAX_ALT_UOMS, type UomConversionRow } from "./productFormTypes";

interface ProductUomEditorProps {
  uoms: UomConversionRow[];
  baseUom: string;
  disabled?: boolean;
  sectionClassName?: string;
  onAdd: () => void;
  onUpdate: (key: string, patch: Partial<UomConversionRow>) => void;
  onRemove: (key: string) => void;
}

export function ProductUomEditor({
  uoms,
  baseUom,
  disabled = false,
  sectionClassName,
  onAdd,
  onUpdate,
  onRemove,
}: ProductUomEditorProps) {
  const normalizedBase = baseUom.trim() || "Pcs";
  const description = `Alternative packaging units (e.g. 1 Box = 12 ${normalizedBase}). Max ${MAX_ALT_UOMS} units.`;

  return (
    <ErpSplitFormSection
      title="Multi-UoM Conversions"
      description={description}
      className={sectionClassName}
      actions={
        <ErpButton
          variant="secondary"
          size="sm"
          rounded="lg"
          disabled={disabled || uoms.length >= MAX_ALT_UOMS}
          onClick={onAdd}
          className="h-8 px-3 text-xs"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add UoM</span>
        </ErpButton>
      }
    >
      {uoms.length === 0 ? (
        <ErpCallout tone="neutral" size="sm">
          No alternative units added. This product currently uses only base UoM{" "}
          <span className="font-mono font-semibold text-ink">{normalizedBase}</span>.
        </ErpCallout>
      ) : (
        <div className="divide-y divide-line">
          {uoms.map((row, idx) => (
            <ErpLineItemRowShell
              key={row.key}
              variant="sheet"
              itemLabel={`Alt UoM #${idx + 1}${
                row.uom_name.trim() && Number(row.conversion_to_base) > 0
                  ? ` · 1 ${row.uom_name.trim()} = ${row.conversion_to_base} ${normalizedBase}`
                  : ""
              }`}
              canRemove
              disabled={disabled}
              removeAriaLabel={`Remove UoM row ${idx + 1}`}
              removeTitle="Remove UoM row"
              onRemove={() => onRemove(row.key)}
            >
              <div className="grid gap-3 sm:grid-cols-4">
                <ErpFormField
                  htmlFor={`${row.key}-name`}
                  label="UoM Name"
                  required
                  size="compact"
                  labelTone="muted"
                >
                  <ErpInput
                    id={`${row.key}-name`}
                    sizeVariant="compact"
                    noMargin
                    autoComplete="off"
                    maxLength={30}
                    placeholder="Box / Carton"
                    value={row.uom_name}
                    onChange={(e) => onUpdate(row.key, { uom_name: e.target.value })}
                    className={ERP_SHEET_LINE_CONTROL_CLASS}
                  />
                </ErpFormField>
                <ErpFormField
                  htmlFor={`${row.key}-conv`}
                  label={`Qty in ${normalizedBase}`}
                  required
                  size="compact"
                  labelTone="muted"
                >
                  <ErpInput
                    id={`${row.key}-conv`}
                    sizeVariant="compact"
                    noMargin
                    mono
                    type="number"
                    min="0.0001"
                    step="any"
                    autoComplete="off"
                    placeholder="12"
                    value={row.conversion_to_base}
                    onChange={(e) => onUpdate(row.key, { conversion_to_base: e.target.value })}
                    className={cn(ERP_SHEET_LINE_CONTROL_CLASS, "tabular-nums")}
                  />
                </ErpFormField>
                <ErpFormField
                  htmlFor={`${row.key}-barcode`}
                  label="UoM Barcode"
                  size="compact"
                  labelTone="muted"
                >
                  <ErpInput
                    id={`${row.key}-barcode`}
                    sizeVariant="compact"
                    noMargin
                    mono
                    autoComplete="off"
                    maxLength={100}
                    placeholder="Optional"
                    value={row.barcode}
                    onChange={(e) => onUpdate(row.key, { barcode: e.target.value })}
                    className={ERP_SHEET_LINE_CONTROL_CLASS}
                  />
                </ErpFormField>
                <ErpFormField
                  htmlFor={`${row.key}-price`}
                  label="Sell Price Override"
                  size="compact"
                  labelTone="muted"
                >
                  <ErpInput
                    id={`${row.key}-price`}
                    sizeVariant="compact"
                    noMargin
                    mono
                    type="number"
                    min="0"
                    step="100"
                    autoComplete="off"
                    placeholder="Default"
                    value={row.sell_price_override}
                    onChange={(e) => onUpdate(row.key, { sell_price_override: e.target.value })}
                    className={cn(ERP_SHEET_LINE_CONTROL_CLASS, "tabular-nums")}
                  />
                </ErpFormField>
              </div>
            </ErpLineItemRowShell>
          ))}
        </div>
      )}
    </ErpSplitFormSection>
  );
}