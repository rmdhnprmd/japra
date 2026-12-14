"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpInspectionLinesSection,
  ErpInspectionRowShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { clampNonNegative } from "@/components/erp/shared/line-items/lineItemUtils";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface GrnInspectionLinesEditorProps {
  selectedPo: PurchaseOrderDto | null;
  goodQtyMap: Record<string, string>;
  damagedQtyMap: Record<string, string>;
  lineNotesMap: Record<string, string>;
  disabled?: boolean;
  onGoodQtyChange: (lineId: string, value: string) => void;
  onDamagedQtyChange: (lineId: string, value: string) => void;
  onLineNotesChange: (lineId: string, value: string) => void;
  onFillRemaining: () => void;
  onClearQty: () => void;
}

/**
 * Quiet-luxury item inspection editor for GRN receiving split sheet.
 */
export function GrnInspectionLinesEditor({
  selectedPo,
  goodQtyMap,
  damagedQtyMap,
  lineNotesMap,
  disabled = false,
  onGoodQtyChange,
  onDamagedQtyChange,
  onLineNotesChange,
  onFillRemaining,
  onClearQty,
}: GrnInspectionLinesEditorProps) {
  return (
    <ErpInspectionLinesSection
      variant="sheet"
      title={`Item Inspection ${selectedPo ? `(${selectedPo.lines.length} SKU)` : ""}`}
      description="Enter accepted Good Qty (updates stock & PO receipt) and Damaged/RTV Qty (returned to vendor; stays open for replacement)."
      showBulkActions={Boolean(selectedPo)}
      disabled={disabled}
      emptyMessage={!selectedPo ? "Select a purchase order above to view items to receive." : null}
      onFillRemaining={onFillRemaining}
      onClearQty={onClearQty}
    >
      {selectedPo?.lines.map((line, index) => {
        const good = clampNonNegative(goodQtyMap[line.id] ?? 0);
        const isOver = good > line.remaining_qty + 1e-6;
        const lineIntakeValue = good * line.unit_price;

        return (
          <ErpInspectionRowShell
            key={line.id}
            variant="sheet"
            isOver={isOver}
            overWarning={`Accepted Good Qty (${good}) exceeds the remaining open quantity (${line.remaining_qty}).`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="font-mono text-[11px] font-semibold tracking-wide text-accent">
                    #{index + 1}
                  </span>
                  {line.sku ? (
                    <span className="font-mono text-[11px] font-semibold text-accent">
                      {line.sku}
                    </span>
                  ) : null}
                  <span className="text-[13px] font-medium text-ink">
                    {line.product_name ?? "Purchase Order Item"}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-muted tabular-nums">
                  Ordered: {line.ordered_qty} {line.uom_name} · Accepted: {line.received_qty}
                  {(line.damaged_qty ?? 0) > 0 ? ` · Damaged/RTV: ${line.damaged_qty}` : ""} ·{" "}
                  <span className="font-semibold text-ink">
                    Remaining: {line.remaining_qty} {line.uom_name}
                  </span>
                </p>
              </div>
              <div className="flex flex-col items-end gap-0.5 text-right">
                <span className="font-mono text-[11px] text-muted tabular-nums">
                  Unit Cost: {formatIdr(line.unit_price)}
                </span>
                <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                  {formatIdr(lineIntakeValue)}
                </span>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-12">
              <ErpFormField
                htmlFor={`grn-good-${line.id}`}
                label={`Good Qty (${line.uom_name})`}
                size="compact"
                labelTone="muted"
                className="sm:col-span-3"
              >
                <ErpInput
                  id={`grn-good-${line.id}`}
                  name={`received_qty_${line.id}`}
                  sizeVariant="compact"
                  noMargin
                  mono
                  disabled={disabled}
                  type="number"
                  min="0"
                  step="0.01"
                  value={goodQtyMap[line.id] ?? "0"}
                  onChange={(e) => onGoodQtyChange(line.id, e.target.value)}
                  className={cn(
                    ERP_SHEET_LINE_CONTROL_CLASS,
                    "tabular-nums",
                    isOver && "border-danger-border focus:border-danger focus:ring-danger/15",
                  )}
                />
              </ErpFormField>
              <ErpFormField
                htmlFor={`grn-damaged-${line.id}`}
                label="Damaged / RTV"
                size="compact"
                labelTone="muted"
                className="sm:col-span-3"
              >
                <ErpInput
                  id={`grn-damaged-${line.id}`}
                  name={`damaged_qty_${line.id}`}
                  sizeVariant="compact"
                  noMargin
                  mono
                  disabled={disabled}
                  type="number"
                  min="0"
                  step="0.01"
                  value={damagedQtyMap[line.id] ?? "0"}
                  onChange={(e) => onDamagedQtyChange(line.id, e.target.value)}
                  className={cn(ERP_SHEET_LINE_CONTROL_CLASS, "tabular-nums")}
                />
              </ErpFormField>
              <ErpFormField
                htmlFor={`grn-line-notes-${line.id}`}
                label="Line Notes (optional)"
                size="compact"
                labelTone="muted"
                className="sm:col-span-6"
              >
                <ErpInput
                  id={`grn-line-notes-${line.id}`}
                  name={`line_notes_${line.id}`}
                  sizeVariant="compact"
                  noMargin
                  disabled={disabled}
                  maxLength={300}
                  placeholder="Reason for discrepancy or damage..."
                  value={lineNotesMap[line.id] ?? ""}
                  onChange={(e) => onLineNotesChange(line.id, e.target.value)}
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                />
              </ErpFormField>
            </div>
          </ErpInspectionRowShell>
        );
      })}
    </ErpInspectionLinesSection>
  );
}
