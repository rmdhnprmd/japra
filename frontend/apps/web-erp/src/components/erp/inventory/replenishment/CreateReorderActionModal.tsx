"use client";

import type { ReplenishmentItemDto } from "@japra/api-contract";
import { ArrowRightLeft, FilePlus2 } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

interface CreateReorderActionModalProps {
  mode: "PR" | "TRANSFER" | null;
  selectedItems: ReplenishmentItemDto[];
  submitting: boolean;
  onClose: () => void;
  onConfirmPr: (
    priority: "LOW" | "NORMAL" | "HIGH" | "URGENT",
    notes: string,
  ) => Promise<boolean>;
  onConfirmTransfer: (sourceBranchId: string, notes: string) => Promise<boolean>;
}

export function CreateReorderActionModal({
  mode,
  selectedItems,
  submitting,
  onClose,
  onConfirmPr,
  onConfirmTransfer,
}: CreateReorderActionModalProps) {
  const [priority, setPriority] = useState<"LOW" | "NORMAL" | "HIGH" | "URGENT">("HIGH");
  const [sourceBranchId, setSourceBranchId] = useState("");
  const [notes, setNotes] = useState("");

  const surplusOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string }>();
    for (const item of selectedItems) {
      for (const sb of item.surplus_branches) {
        if (!map.has(sb.branch_id)) {
          map.set(sb.branch_id, {
            value: sb.branch_id,
            label: `${sb.branch_name ?? sb.branch_code ?? sb.branch_id} (+${formatGroupedNumber(sb.surplus_qty)} surplus)`,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [selectedItems]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || !mode) return;
    if (mode === "PR") {
      await onConfirmPr(priority, notes);
    } else if (sourceBranchId) {
      await onConfirmTransfer(sourceBranchId, notes);
    }
  }

  return (
    <ErpSheetModal
      open={mode !== null}
      onClose={onClose}
      onExited={() => {
        setNotes("");
        setSourceBranchId("");
      }}
      title={
        mode === "PR"
          ? "Generate Draft Purchase Requisition"
          : "Generate Draft Branch Transfer"
      }
      subtitle={`${selectedItems.length} selected SKU(s) for ${selectedItems[0]?.branch_name ?? "branch"}`}
      titleId="reorder-action-modal-title"
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={mode === "TRANSFER" && !sourceBranchId}
      submitLabel={
        submitting
          ? "Creating..."
          : mode === "PR"
            ? "Create Draft PR"
            : "Create Draft Transfer"
      }
      submitIcon={
        mode === "PR" ? (
          <FilePlus2 className="size-3.5" aria-hidden />
        ) : (
          <ArrowRightLeft className="size-3.5" aria-hidden />
        )
      }
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6">
        <ErpSplitFormSection
          title={mode === "PR" ? "Requisition Settings" : "Source Branch"}
          description="You will be redirected to the created draft document for final review."
        >
          <div className="space-y-4">
            {mode === "PR" ? (
              <ErpFormField htmlFor="reorder-pr-priority" label="Priority">
                <ErpSelect
                  id="reorder-pr-priority"
                  value={priority}
                  onChange={(e) =>
                    setPriority(
                      e.target.value as "LOW" | "NORMAL" | "HIGH" | "URGENT",
                    )
                  }
                >
                  <option value="URGENT">Urgent</option>
                  <option value="HIGH">High</option>
                  <option value="NORMAL">Normal</option>
                  <option value="LOW">Low</option>
                </ErpSelect>
              </ErpFormField>
            ) : (
              <ErpFormField htmlFor="reorder-trf-source" label="Origin Surplus Branch">
                <ErpSelect
                  id="reorder-trf-source"
                  value={sourceBranchId}
                  onChange={(e) => setSourceBranchId(e.target.value)}
                >
                  <option value="">Select source branch...</option>
                  {surplusOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </ErpSelect>
              </ErpFormField>
            )}

            <ErpFormField htmlFor="reorder-action-notes" label="Notes">
              <ErpTextarea
                id="reorder-action-notes"
                rows={3}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional replenishment instructions..."
              />
            </ErpFormField>
          </div>
        </ErpSplitFormSection>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
