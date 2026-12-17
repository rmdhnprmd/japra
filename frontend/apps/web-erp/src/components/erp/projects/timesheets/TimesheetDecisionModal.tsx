"use client";

import type { ProjectTimesheetDto } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpFormField,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCodeBadge, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { decideProjectTimesheet } from "@/lib/workspace/client/projectTimesheetsClient";

interface TimesheetDecisionModalProps {
  open: boolean;
  timesheet: ProjectTimesheetDto | null;
  onClose: () => void;
  onDecided: (msg: string) => Promise<void>;
}

export function TimesheetDecisionModal({
  open,
  timesheet,
  onClose,
  onDecided,
}: TimesheetDecisionModalProps) {
  const [decision, setDecision] = useState<"APPROVE" | "REQUEST_REVISION" | "REJECT">("APPROVE");
  const [notes, setNotes] = useState("");
  const { submitting, errorMessage, setErrorMessage, runMutation } = useErpMutation();

  if (!timesheet) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!timesheet) return;
    if (decision !== "APPROVE" && !notes.trim()) {
      setErrorMessage("Provide feedback notes when requesting revision or rejecting a timesheet.");
      return;
    }
    await runMutation(
      () =>
        decideProjectTimesheet(timesheet.id, {
          decision,
          decision_notes: notes.trim() || undefined,
        }),
      {
        errorFallback: "Failed to record timesheet decision.",
        onSuccess: async (res) => {
          await onDecided(
            `Timesheet ${timesheet.timesheet_number} marked as ${res.data.timesheet.status}.`,
          );
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="timesheet-decision-modal-title"
      title="Manager Timesheet Review"
      titleBadge={<ErpCodeBadge code={timesheet.timesheet_number} />}
      subtitle={`${timesheet.worker_name} · ${timesheet.total_hours.toFixed(1)}h total (${timesheet.billable_hours.toFixed(1)}h billable)`}
      closeDisabled={submitting}
      panelClassName="w-full max-w-lg"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={decision === "APPROVE" ? "Approve Timesheet" : "Submit Decision"}
    >
      <div className="space-y-4">
        <ErpFormField label="Decision" required>
          <ErpSelect
            value={decision}
            onChange={(e) => setDecision(e.target.value as "APPROVE" | "REQUEST_REVISION" | "REJECT")}
          >
            <option value="APPROVE">Approve Timesheet</option>
            <option value="REQUEST_REVISION">Request Revision (Return to Draft)</option>
            <option value="REJECT">Reject Timesheet</option>
          </ErpSelect>
        </ErpFormField>
        <ErpFormField label="Review Notes" required={decision !== "APPROVE"}>
          <ErpTextarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional approval note or required revision feedback..."
            required={decision !== "APPROVE"}
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
