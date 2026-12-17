"use client";

import type { ProjectSummaryDto } from "@japra/api-contract";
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
  projects?: ProjectSummaryDto[];
  submitting: boolean;
  idPrefix: string;
  title?: string;
  description?: string;
  variant?: "card" | "sheet";
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftBillLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function SupplierBillLineItemsEditor({
  lines,
  projects = [],
  submitting,
  idPrefix,
  title = "Bill Line Items",
  description = "Add 1–100 bill lines with quantity, unit price, and PPN rate.",
  variant = "card",
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: SupplierBillLineItemsEditorProps) {
  const isSheet = variant === "sheet";

  return (
    <ErpLineItemsEditorShell
      variant={variant}
      icon={isSheet ? undefined : Receipt}
      headerBorder={!isSheet}
      title={`${title} (${lines.length})`}
      description={description}
      addLabel="Add Line"
      addDisabled={submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => (
        <SupplierBillLineItemRow
          key={line.key}
          variant={variant}
          line={line}
          index={index}
          projects={projects}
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
