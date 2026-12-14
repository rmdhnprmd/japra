"use client";

import type {
  ProductDto,
  PurchaseRequisitionDetailDto,
  PurchaseRequisitionPriority,
  SupplierDto,
} from "@japra/api-contract";
import { useEffect, useState, type FormEvent } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalChrome";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import type { UpsertPurchaseRequisitionPayload } from "@/lib/workspace/client/purchasing/requisitions";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  buildDraftPrLinesFromDetail,
  calculateDraftPrTotal,
  createEmptyDraftPrLine,
  type DraftPrLineState,
} from "./prUtils";
import { RequisitionDetailsSection } from "./RequisitionDetailsSection";
import { RequisitionLineItemsEditor } from "./RequisitionLineItemsEditor";

interface RequisitionEditModalProps {
  open: boolean;
  requisition: PurchaseRequisitionDetailDto | null;
  products: ProductDto[];
  suppliers: SupplierDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSave: (
    prId: string,
    payload: Omit<UpsertPurchaseRequisitionPayload, "branch_id">,
  ) => Promise<boolean>;
}

export function RequisitionEditModal({
  open,
  requisition,
  products,
  suppliers,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
}: RequisitionEditModalProps) {
  const [priority, setPriority] = useState<PurchaseRequisitionPriority>("NORMAL");
  const [neededByDate, setNeededByDate] = useState("");
  const [department, setDepartment] = useState("");
  const [justification, setJustification] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftPrLineState[]>([]);

  useEffect(() => {
    if (!open || !requisition) return;
    let active = true;
    async function hydrate() {
      if (!active || !requisition) return;
      setPriority(requisition.priority);
      setNeededByDate(requisition.needed_by_date ?? "");
      setDepartment(requisition.department_or_cost_center ?? "");
      setJustification(requisition.justification ?? "");
      setNotes(requisition.notes ?? "");
      setLines(buildDraftPrLinesFromDetail(requisition));
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [open, requisition]);

  const { estimatedTotal } = calculateDraftPrTotal(lines);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!requisition) return;
    await onSave(requisition.id, {
      priority,
      needed_by_date: neededByDate || undefined,
      department_or_cost_center: department.trim() || undefined,
      justification: justification.trim() || undefined,
      notes: notes.trim() || undefined,
      lines: lines.map((l) => ({
        product_id: l.product_id,
        qty_requested: Number(l.qty_requested) || 0,
        estimated_unit_price: Number(l.estimated_unit_price) || 0,
        preferred_supplier_id: l.preferred_supplier_id || undefined,
        notes: l.notes.trim() || undefined,
      })),
    });
  }

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-4xl"
      ariaLabel="Edit Draft Purchase Requisition"
    >
      <ErpModalFrame
        eyebrow={requisition?.pr_number}
        title="Edit Draft Requisition"
        onClose={onClose}
        closeDisabled={submitting}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <ErpModalError message={errorMessage} />

          <ErpSplitFormCanvas>
            <RequisitionDetailsSection
              idPrefix="edit-pr"
              showBranchSelector={false}
              priority={priority}
              onPriorityChange={setPriority}
              neededByDate={neededByDate}
              onNeededByDateChange={setNeededByDate}
              department={department}
              onDepartmentChange={setDepartment}
              justification={justification}
              onJustificationChange={setJustification}
              disabled={submitting}
            />

            <RequisitionLineItemsEditor
              idPrefix="edit-pr"
              lines={lines}
              products={products}
              suppliers={suppliers}
              disabled={submitting}
              onAddLine={() =>
                setLines((prev) => [
                  ...prev,
                  createEmptyDraftPrLine(`pr-line-${Date.now()}`, products),
                ])
              }
              onUpdateLine={(key, patch) =>
                setLines((prev) =>
                  prev.map((l) => (l.key === key ? { ...l, ...patch } : l)),
                )
              }
              onRemoveLine={(key) =>
                setLines((prev) =>
                  prev.length <= 1 ? prev : prev.filter((l) => l.key !== key),
                )
              }
            />

            <ErpSplitNotesSection
              id="edit-pr-notes"
              title="Notes"
              description="Internal remarks"
              label="Notes"
              maxLength={500}
              rows={2}
              value={notes}
              onChange={setNotes}
              disabled={submitting}
            />
          </ErpSplitFormCanvas>

          <ErpModalFooter
            leading={
              <span className="font-mono text-xs text-muted">
                Est. Total: <strong className="text-ink">{formatIdr(estimatedTotal)}</strong>
              </span>
            }
            onCancel={onClose}
            submitting={submitting}
            submitDisabled={lines.length === 0 || lines.some((l) => !l.product_id)}
            submitLabel="Save Draft Changes"
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
