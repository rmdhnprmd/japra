"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpInspectionLinesSection,
  ErpInspectionRowShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { clampNonNegative } from "@/components/erp/shared/line-items/lineItemUtils";
import { formatIdr } from "@/lib/workspace/formatters";

interface GrnInspectionLinesEditorProps {
  selectedPo: PurchaseOrderDto | null;
  goodQtyMap: Record<string, string>;
  damagedQtyMap: Record<string, string>;
  lineNotesMap: Record<string, string>;
  onGoodQtyChange: (lineId: string, value: string) => void;
  onDamagedQtyChange: (lineId: string, value: string) => void;
  onLineNotesChange: (lineId: string, value: string) => void;
  onFillRemaining: () => void;
  onClearQty: () => void;
}

export function GrnInspectionLinesEditor({
  selectedPo,
  goodQtyMap,
  damagedQtyMap,
  lineNotesMap,
  onGoodQtyChange,
  onDamagedQtyChange,
  onLineNotesChange,
  onFillRemaining,
  onClearQty,
}: GrnInspectionLinesEditorProps) {
  return (
    <ErpInspectionLinesSection
      title={`Item Inspection ${selectedPo ? `(${selectedPo.lines.length} SKU)` : ""}`}
      description="Enter accepted Good Qty (updates stock & PO receipt) and Damaged/RTV Qty (returned to vendor; stays open for replacement)."
      showBulkActions={Boolean(selectedPo)}
      emptyMessage={!selectedPo ? "Select a purchase order above to view items to receive." : null}
      onFillRemaining={onFillRemaining}
      onClearQty={onClearQty}
    >
      {selectedPo?.lines.map((line, index) => {
        const good = clampNonNegative(goodQtyMap[line.id] ?? 0);
        const isOver = good > line.remaining_qty + 1e-6;

        return (
          <ErpInspectionRowShell
            key={line.id}
            isOver={isOver}
            overWarning={`Accepted Good Qty (${good}) exceeds the remaining open quantity (${line.remaining_qty}).`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-ink">
                  <span className="mr-1.5 font-mono text-[11px] text-accent">#{index + 1}</span>
                  <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted">
                  Ordered: {line.ordered_qty} {line.uom_name} · Accepted: {line.received_qty}
                  {(line.damaged_qty ?? 0) > 0 ? ` · Damaged/RTV: ${line.damaged_qty}` : ""} ·{" "}
                  <span className="font-semibold text-ink">
                    Remaining: {line.remaining_qty} {line.uom_name}
                  </span>
                </p>
              </div>
              <span className="font-mono text-[11px] text-muted">
                Unit Cost: {formatIdr(line.unit_price)}
              </span>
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
                  mono
                  type="number"
                  min="0"
                  step="0.01"
                  value={goodQtyMap[line.id] ?? "0"}
                  onChange={(e) => onGoodQtyChange(line.id, e.target.value)}
                  className="text-xs"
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
                  mono
                  type="number"
                  min="0"
                  step="0.01"
                  value={damagedQtyMap[line.id] ?? "0"}
                  onChange={(e) => onDamagedQtyChange(line.id, e.target.value)}
                  className="text-xs"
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
                  maxLength={300}
                  placeholder="Reason for discrepancy or damage..."
                  value={lineNotesMap[line.id] ?? ""}
                  onChange={(e) => onLineNotesChange(line.id, e.target.value)}
                  className="text-xs"
                />
              </ErpFormField>
            </div>
          </ErpInspectionRowShell>
        );
      })}
    </ErpInspectionLinesSection>
  );
}