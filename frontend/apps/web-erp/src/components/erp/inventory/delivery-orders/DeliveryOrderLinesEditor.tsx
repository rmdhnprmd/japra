"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpInspectionLinesSection,
  ErpInspectionRowShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { clampNonNegative } from "@/components/erp/shared/line-items/lineItemUtils";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface DeliveryOrderLinesEditorProps {
  selectedSo: SalesOrderDto | null;
  deliverableLines: SalesOrderDto["lines"];
  lineQtys: Record<string, string>;
  disabled?: boolean;
  onUpdateLineQty: (lineId: string, value: string) => void;
  onFillRemaining: () => void;
  onClearQty: () => void;
}

/**
 * Quiet-luxury item allocation editor for outbound Delivery Order split sheet.
 */
export function DeliveryOrderLinesEditor({
  selectedSo,
  deliverableLines,
  lineQtys,
  disabled = false,
  onUpdateLineQty,
  onFillRemaining,
  onClearQty,
}: DeliveryOrderLinesEditorProps) {
  const emptyMessage = !selectedSo
    ? "Select a sales order above to view items ready for dispatch."
    : deliverableLines.length === 0
      ? "All items on this sales order have been fully delivered."
      : null;

  return (
    <ErpInspectionLinesSection
      variant="sheet"
      title={`Lines to Dispatch ${selectedSo ? `(${deliverableLines.length} deliverable SKU)` : ""}`}
      description="Set dispatch quantities per order line. Enter 0 for lines held back."
      showBulkActions={Boolean(selectedSo && deliverableLines.length > 0)}
      disabled={disabled}
      emptyMessage={emptyMessage}
      onFillRemaining={onFillRemaining}
      onClearQty={onClearQty}
    >
      {deliverableLines.map((line, index) => {
        const dispatchQty = clampNonNegative(lineQtys[line.id] ?? 0);
        const isOver = dispatchQty > line.remaining_qty + 1e-6;
        const lineDispatchValue = dispatchQty * line.unit_price;

        return (
          <ErpInspectionRowShell
            key={line.id}
            variant="sheet"
            isOver={isOver}
            overWarning={
              <>
                Dispatch quantity ({dispatchQty}) exceeds the remaining open quantity (
                {line.remaining_qty}).
              </>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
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
                    {line.product_name ?? "Sales Order Item"}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-muted tabular-nums">
                  Ordered: {line.ordered_qty} {line.uom_name} · Delivered: {line.delivered_qty} ·{" "}
                  <span className="font-semibold text-ink">
                    Remaining: {line.remaining_qty} {line.uom_name}
                  </span>
                </p>
              </div>

              <div className="flex items-end gap-4">
                <div className="hidden text-right sm:block">
                  <span className="block font-mono text-[11px] text-muted tabular-nums">
                    Unit: {formatIdr(line.unit_price)}
                  </span>
                  <span className="mt-0.5 block font-mono text-xs font-semibold text-ink tabular-nums">
                    {formatIdr(lineDispatchValue)}
                  </span>
                </div>

                <ErpFormField
                  htmlFor={`do-line-qty-${line.id}`}
                  label={`Dispatch Qty (${line.uom_name})`}
                  size="compact"
                  labelTone="muted"
                  className="w-36 shrink-0"
                >
                  <ErpInput
                    id={`do-line-qty-${line.id}`}
                    name={`line_qty_${line.id}`}
                    sizeVariant="compact"
                    noMargin
                    mono
                    disabled={disabled}
                    type="number"
                    min="0"
                    max={line.remaining_qty}
                    step="0.01"
                    autoComplete="off"
                    value={lineQtys[line.id] ?? "0"}
                    onChange={(e) => onUpdateLineQty(line.id, e.target.value)}
                    className={cn(
                      ERP_SHEET_LINE_CONTROL_CLASS,
                      "text-right tabular-nums",
                      isOver && "border-danger-border focus:border-danger focus:ring-danger/15",
                    )}
                  />
                </ErpFormField>
              </div>
            </div>
          </ErpInspectionRowShell>
        );
      })}
    </ErpInspectionLinesSection>
  );
}