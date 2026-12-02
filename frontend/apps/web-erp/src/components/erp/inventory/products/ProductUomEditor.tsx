"use client";

import { Layers, Plus } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpLineItemRowShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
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
    <ErpFormSectionCard
      icon={Layers}
      title="Multi-UoM Conversions (Optional)"
      description={`Alternative packaging units (e.g. 1 Box = 12 ${normalizedBase}). Max ${MAX_ALT_UOMS} units.`}
      actions={
        <ErpButton
          variant="secondary"
          size="sm"
          disabled={disabled || uoms.length >= MAX_ALT_UOMS}
          onClick={onAdd}
          className="min-h-8"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add UoM</span>
        </ErpButton>
      }
    >
      {uoms.length === 0 ? (
        <ErpStatusBox
          variant="dashed"
          className="mt-4 bg-bg/50"
          message={
            <>
              No alternative units added. This product uses only base UoM{" "}
              <span className="font-mono font-semibold text-ink">{normalizedBase}</span>.
            </>
          }
        />
      ) : (
        <div className="mt-4 space-y-3">
          {uoms.map((row, idx) => (
            <ErpLineItemRowShell
              key={row.key}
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
                    autoComplete="off"
                    maxLength={30}
                    placeholder="Box / Carton"
                    value={row.uom_name}
                    onChange={(e) => onUpdate(row.key, { uom_name: e.target.value })}
                    className="text-xs"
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
                    mono
                    type="number"
                    min="0.0001"
                    step="any"
                    autoComplete="off"
                    placeholder="12"
                    value={row.conversion_to_base}
                    onChange={(e) => onUpdate(row.key, { conversion_to_base: e.target.value })}
                    className="text-xs"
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
                    mono
                    autoComplete="off"
                    maxLength={100}
                    placeholder="Optional"
                    value={row.barcode}
                    onChange={(e) => onUpdate(row.key, { barcode: e.target.value })}
                    className="text-xs"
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
                    mono
                    type="number"
                    min="0"
                    step="100"
                    autoComplete="off"
                    placeholder="Default"
                    value={row.sell_price_override}
                    onChange={(e) => onUpdate(row.key, { sell_price_override: e.target.value })}
                    className="text-xs"
                  />
                </ErpFormField>
              </div>
            </ErpLineItemRowShell>
          ))}
        </div>
      )}
    </ErpFormSectionCard>
  );
}