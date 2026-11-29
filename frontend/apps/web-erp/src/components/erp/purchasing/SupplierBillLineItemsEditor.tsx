"use client";

import { Receipt } from "lucide-react";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/ErpLineItemPrimitives";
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
  onChangeLines: (next: DraftBillLineState[]) => void;
}

export function SupplierBillLineItemsEditor({
  lines,
  submitting,
  idPrefix,
  onAddLine,
  onChangeLines,
}: SupplierBillLineItemsEditorProps) {
  function updateLine(key: string, patch: Partial<DraftBillLineState>) {
    onChangeLines(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function removeLine(key: string) {
    if (lines.length <= 1) return;
    onChangeLines(lines.filter((line) => line.key !== key));
  }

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
          onUpdate={updateLine}
          onRemove={removeLine}
        />
      ))}
    </ErpLineItemsEditorShell>
  );
}
