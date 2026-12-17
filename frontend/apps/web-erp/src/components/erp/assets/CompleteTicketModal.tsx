"use client";

import type { AssetMaintenanceTicketRecord } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCodeBadge, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { completeMaintenanceTicket } from "@/lib/workspace/client/assetsClient";
import { MAINTENANCE_COA_OPTIONS } from "./assetStatusMeta";

export function CompleteTicketModal({
  ticket,
  onClose,
  onCompleted,
}: {
  ticket: AssetMaintenanceTicketRecord | null;
  onClose: () => void;
  onCompleted: (msg: string) => Promise<void>;
}) {
  const [actualCost, setActualCost] = useState("");
  const [completedDate, setCompletedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [coaCode, setCoaCode] = useState<"2101" | "1102" | "1101">("2101");
  const [notes, setNotes] = useState("");
  const { submitting, errorMessage, runMutation } = useErpMutation();

  if (!ticket) return null;
  const resolvedCost = actualCost !== "" ? Number(actualCost) : ticket.estimated_cost;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ticket) return;
    await runMutation(
      () =>
        completeMaintenanceTicket(ticket.id, {
          actual_cost: resolvedCost,
          completed_date: completedDate,
          settlement_coa_code: coaCode,
          notes: notes.trim() || undefined,
        }),
      {
        errorFallback: "Failed to complete ticket.",
        onSuccess: async () => {
          setActualCost("");
          setNotes("");
          await onCompleted(
            `Ticket ${ticket.ticket_number} completed & Maintenance Expense posted.`,
          );
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={Boolean(ticket)}
      onClose={onClose}
      titleId="complete-ticket-modal-title"
      title="Complete Service & Post Expense"
      titleBadge={<ErpCodeBadge code={ticket.ticket_number} />}
      subtitle={ticket.title}
      panelClassName="w-full max-w-md"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitLabel={submitting ? "Posting..." : "Complete Ticket"}
      submitVariant="positive"
      submitting={submitting}
    >
      <div className="space-y-3 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField label="Actual Cost (IDR)" required>
            <ErpInput
              type="number"
              min="0"
              step="1000"
              value={actualCost === "" ? String(ticket.estimated_cost) : actualCost}
              onChange={(e) => setActualCost(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Completion Date" required>
            <ErpInput
              type="date"
              value={completedDate}
              onChange={(e) => setCompletedDate(e.target.value)}
              required
            />
          </ErpFormField>
        </div>
        <ErpFormField label="Settlement COA (6302 vs Cash/Bank/AP)">
          <ErpSelect value={coaCode} onChange={(e) => setCoaCode(e.target.value as typeof coaCode)}>
            {MAINTENANCE_COA_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
        <ErpFormField label="Completion Notes">
          <ErpTextarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
