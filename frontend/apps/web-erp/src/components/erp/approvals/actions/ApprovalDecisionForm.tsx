"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useState } from "react";
import { ApprovalSettlementFields } from "@/components/erp/approvals/actions/ApprovalSettlementFields";
import { useApprovalDecisionForm } from "@/components/erp/approvals/actions/useApprovalDecisionForm";
import type { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpButton,
  ErpFormField,
  ErpPinInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ApprovalDecisionFormProps {
  item: ApprovalItemDto;
  isTa: boolean;
  isPending: boolean;
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string, devAuditorToken?: string | null) => Promise<void> | void;
}

export function ApprovalDecisionForm(props: ApprovalDecisionFormProps) {
  const { item, isPending } = props;
  const form = useApprovalDecisionForm(props);
  const [notesError, setNotesError] = useState<string | null>(null);
  const notesFieldId = `approval-decision-notes-${item.id}`;
  const notesErrorId = `${notesFieldId}-error`;

  function handleDecisionWithNotes(mode: "REJECT" | "REQUEST_CHANGES") {
    if (form.isDecisionBlocked) return;

    if (!form.decisionNotes.trim()) {
      const message = "Enter a reason or note before rejecting or requesting changes.";
      setNotesError(message);
      props.onBeforeAction();
      props.onValidationError(message);
      document.getElementById(notesFieldId)?.focus();
      return;
    }

    setNotesError(null);
    form.handleRejectOrChanges(mode);
  }

  return (
    <div className="space-y-3 rounded-xl border border-line p-4">
      {form.isEscalatedTierBlocked ? (
        <ErpCallout tone="caution" size="sm" className="rounded-lg p-2.5">
          <p className="font-semibold">Tier 2 Authority Required</p>
          <p className="mt-0.5 text-muted">
            This item has been escalated to Tenant Admin / Deputy level. Decision actions are
            locked for Tier 1 approvers.
          </p>
        </ErpCallout>
      ) : null}

      <ErpFormField
        htmlFor={notesFieldId}
        label={`Decision Notes${item.requires_single_owner_override ? " (Required, min. 10 characters)" : ""}`}
        size="compact"
      >
        <ErpTextarea
          id={notesFieldId}
          rows={2}
          disabled={isPending || form.isDecisionBlocked}
          title={form.decisionBlockReason}
          value={form.decisionNotes}
          onChange={(e) => {
            if (notesError && e.target.value.trim()) {
              setNotesError(null);
            }
            form.setDecisionNotes(e.target.value);
          }}
          aria-invalid={Boolean(notesError) || undefined}
          aria-describedby={notesError ? notesErrorId : undefined}
          placeholder={
            form.decisionBlockReason ??
            "Add approval notes, rejection reason, or revision instructions..."
          }
          className={
            notesError
              ? "border-danger bg-surface-2 focus:border-danger"
              : "border-line bg-surface-2"
          }
        />
        {notesError ? (
          <p id={notesErrorId} role="alert" className="mt-1 text-[11px] font-medium text-danger-ink">
            {notesError}
          </p>
        ) : null}
      </ErpFormField>

      {item.requires_single_owner_override || item.is_period_reopen || form.requiresSoloPayrollPin ? (
        <ErpFormField
          htmlFor={`approval-online-pin-${item.id}`}
          label={
            item.is_period_reopen
              ? "Tenant Admin Online PIN (48-Hour Period Reopen)"
              : form.requiresSoloPayrollPin
                ? "Tenant Admin Online PIN (Owner Payroll — required for Light profile)"
                : "Tenant Admin Online PIN (Single-Owner Override)"
          }
          size="compact"
        >
          <ErpPinInput
            id={`approval-online-pin-${item.id}`}
            value={form.onlinePin}
            onValueChange={form.setOnlinePin}
            placeholder="6–8 digit TA Online PIN"
            className="border-line bg-surface-2"
          />
        </ErpFormField>
      ) : null}

      {item.auditor_oversight?.requires_auditor_oversight ? (
        <ErpCallout tone="caution" size="sm" className="rounded-lg p-2.5">
          <p className="font-semibold">
            Awaiting External Auditor Signature (256-bit One-Time Link)
          </p>
          <p className="mt-0.5 text-muted">
            Under Solo-Admin Strict mode, an External Auditor must approve this Owner Payroll
            sub-batch via the 24-hour link before disbursement.
          </p>
        </ErpCallout>
      ) : null}

      {form.supportsEmergencySettlement && !form.isDecisionBlocked ? (
        <ApprovalSettlementFields
          includeSettlement={form.includeSettlement}
          settlementAccount={form.settlementAccount}
          settlementDate={form.settlementDate}
          settlementRef={form.settlementRef}
          onToggle={form.setIncludeSettlement}
          onAccountChange={form.setSettlementAccount}
          onDateChange={form.setSettlementDate}
          onRefChange={form.setSettlementRef}
        />
      ) : null}

      <div className="flex flex-wrap gap-2 pt-1">
        <ErpButton
          disabled={isPending || form.isDecisionBlocked}
          title={form.decisionBlockReason}
          onClick={() => {
            setNotesError(null);
            form.handleApprove();
          }}
          className="min-h-9 px-3.5 disabled:opacity-40"
        >
          <CheckCircle2 className="size-3.5" aria-hidden />
          <span>
            {item.requires_single_owner_override ? "Approve (Single-Owner Override)" : "Approve"}
          </span>
        </ErpButton>

        <ErpButton
          variant="secondary"
          disabled={isPending || form.isDecisionBlocked}
          title={form.decisionBlockReason}
          onClick={() => handleDecisionWithNotes("REQUEST_CHANGES")}
          className="min-h-9 border-warning/40 bg-tint-peach px-3 font-semibold text-[var(--tint-ink-peach)] hover:bg-tint-peach/90 disabled:opacity-40"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          <span>Request Changes</span>
        </ErpButton>

        <ErpButton
          variant="danger"
          disabled={isPending || form.isDecisionBlocked}
          title={form.decisionBlockReason}
          onClick={() => handleDecisionWithNotes("REJECT")}
          className="min-h-9 border-danger/40 bg-tint-rose px-3 text-[var(--tint-ink-rose)] disabled:opacity-40"
        >
          <XCircle className="size-3.5" aria-hidden />
          <span>Reject</span>
        </ErpButton>
      </div>
    </div>
  );
}
