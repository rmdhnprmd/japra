"use client";

import { Receipt } from "lucide-react";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { SupplierBillLineItemRow } from "./SupplierBillLineItemRow";
import type { DraftBillLineState } from "./supplierBillLineUtils";

export {
  buildDraftBillLinesFromBill,
  buildDraftBillLinesFromPo,
  calculateDraftBillTotals,
  createEmptyBillLine,
  serializeDraftBillLines,
  type DraftBillLineState,
  type DraftBillTotals,
} from "./supplierBillLineUtils";

interface SupplierBillLineItemsEditorProps {
  lines: DraftBillLineState[];
  submitting: boolean;
  idPrefix: string;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftBillLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function SupplierBillLineItemsEditor({
  lines,
  submitting,
  idPrefix,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: SupplierBillLineItemsEditorProps) {
  return (
    <ErpLineItemsEditorShell
      icon={Receipt}
      headerBorder
      title={`Bill Line Items (${lines.length})`}
      description="Add 1–100 bill lines with quantity, unit price, and PPN rate."
      addDisabled={submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => (
        <SupplierBillLineItemRow
          key={line.key}
          line={line}
          index={index}
          idPrefix={idPrefix}
          canRemove={lines.length > 1}
          disabled={submitting}
          onUpdate={onUpdateLine}
          onRemove={onRemoveLine}
        />
      ))}
    </ErpLineItemsEditorShell>
  );
}
