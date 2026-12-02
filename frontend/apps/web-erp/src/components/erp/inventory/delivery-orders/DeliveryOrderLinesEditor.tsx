"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpInspectionLinesSection,
  ErpInspectionRowShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface DeliveryOrderLinesEditorProps {
  selectedSo: SalesOrderDto | null;
  deliverableLines: SalesOrderDto["lines"];
  lineQtys: Record<string, string>;
  onUpdateLineQty: (lineId: string, value: string) => void;
  onFillRemaining: () => void;
  onClearQty: () => void;
}

export function DeliveryOrderLinesEditor({
  selectedSo,
  deliverableLines,
  lineQtys,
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
      title={`Lines to Dispatch ${selectedSo ? `(${deliverableLines.length} deliverable SKU)` : ""}`}
      description="Set dispatch quantities per order line. Enter 0 for lines held back."
      showBulkActions={Boolean(selectedSo && deliverableLines.length > 0)}
      emptyMessage={emptyMessage}
      onFillRemaining={onFillRemaining}
      onClearQty={onClearQty}
    >
      {deliverableLines.map((line, index) => {
        const dispatchQty = Math.max(0, Number(lineQtys[line.id] ?? 0) || 0);
        const isOver = dispatchQty > line.remaining_qty + 1e-6;

        return (
          <ErpInspectionRowShell
            key={line.id}
            isOver={isOver}
            overWarning={
              <>
                Dispatch quantity ({dispatchQty}) exceeds the remaining open quantity (
                {line.remaining_qty}).
              </>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-ink">
                  <span className="mr-1.5 font-mono text-[11px] text-accent">#{index + 1}</span>
                  <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted">
                  Ordered: {line.ordered_qty} {line.uom_name} · Delivered: {line.delivered_qty} ·{" "}
                  <span className="font-semibold text-ink">
                    Remaining: {line.remaining_qty} {line.uom_name}
                  </span>
                </p>
              </div>

              <ErpFormField
                htmlFor={`do-line-qty-${line.id}`}
                label={`Dispatch Qty (${line.uom_name})`}
                size="compact"
                labelTone="muted"
                className="w-36"
              >
                <ErpInput
                  id={`do-line-qty-${line.id}`}
                  name={`line_qty_${line.id}`}
                  sizeVariant="compact"
                  mono
                  type="number"
                  min="0"
                  max={line.remaining_qty}
                  step="0.01"
                  autoComplete="off"
                  value={lineQtys[line.id] ?? "0"}
                  onChange={(e) => onUpdateLineQty(line.id, e.target.value)}
                  className="bg-surface text-right text-xs"
                />
              </ErpFormField>
            </div>
          </ErpInspectionRowShell>
        );
      })}
    </ErpInspectionLinesSection>
  );
}