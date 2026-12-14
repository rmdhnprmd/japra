"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { CheckCircle2, RotateCcw, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import { useState } from "react";
import { ApprovalSettlementFields } from "@/components/erp/approvals/actions/ApprovalSettlementFields";
import { useApprovalDecisionForm } from "@/components/erp/approvals/actions/useApprovalDecisionForm";
import type { ApprovalDetailVariant } from "@/components/erp/approvals/detail/ApprovalSubjectLayout";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import type { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import {
  ErpButton,
  ErpFormField,
  ErpPinInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface ApprovalDecisionFormProps {
  item: ApprovalItemDto;
  isTa: boolean;
  isPending: boolean;
  variant?: ApprovalDetailVariant;
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string, devAuditorToken?: string | null) => Promise<void> | void;
}

export function ApprovalDecisionForm(props: ApprovalDecisionFormProps) {
  const { item, isPending, variant = "card" } = props;
  const isSheet = variant === "sheet";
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
    <div className={cn(isSheet ? "space-y-4" : "space-y-3 rounded-xl border border-line p-4")}>
      {isSheet ? (
        <div>
          <h3 className="text-[13px] font-semibold tracking-tight text-ink">Decision</h3>
          <p className="mt-0.5 text-xs text-muted">
            Approve directly, or add notes before requesting changes or rejecting.
          </p>
        </div>
      ) : null}

      {form.isEscalatedTierBlocked ? (
        isSheet ? (
          <ErpGovernanceNote
            icon={ShieldAlert}
            tone="warning"
            title="Tier 2 Authority Required"
          >
            This item has been escalated to Tenant Admin / Deputy level. Decision actions are
            locked for Tier 1 approvers.
          </ErpGovernanceNote>
        ) : (
          <ErpCallout tone="caution" size="sm" className="rounded-lg p-2.5">
            <p className="font-semibold">Tier 2 Authority Required</p>
            <p className="mt-0.5 text-muted">
              This item has been escalated to Tenant Admin / Deputy level. Decision actions are
              locked for Tier 1 approvers.
            </p>
          </ErpCallout>
        )
      ) : null}

      <ErpFormField
        htmlFor={notesFieldId}
        label={`Decision Notes${item.requires_single_owner_override ? " (Required, min. 10 characters)" : ""}`}
        size="compact"
      >
        <ErpTextarea
          id={notesFieldId}
          rows={isSheet ? 3 : 2}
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
          className={cn(
            isSheet ? ERP_SPLIT_TEXTAREA_CLASS : "border-line bg-surface-2",
            notesError && "border-danger focus:border-danger",
          )}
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
            className={isSheet ? ERP_SPLIT_INPUT_CLASS : "border-line bg-surface-2"}
          />
        </ErpFormField>
      ) : null}

      {item.auditor_oversight?.requires_auditor_oversight ? (
        isSheet ? (
          <ErpGovernanceNote
            icon={ShieldCheck}
            tone="warning"
            title="Awaiting External Auditor Signature"
          >
            Under Solo-Admin Strict mode, an External Auditor must approve this Owner Payroll
            sub-batch via the 24-hour 256-bit link before disbursement.
          </ErpGovernanceNote>
        ) : (
          <ErpCallout tone="caution" size="sm" className="rounded-lg p-2.5">
            <p className="font-semibold">
              Awaiting External Auditor Signature (256-bit One-Time Link)
            </p>
            <p className="mt-0.5 text-muted">
              Under Solo-Admin Strict mode, an External Auditor must approve this Owner Payroll
              sub-batch via the 24-hour link before disbursement.
            </p>
          </ErpCallout>
        )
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

      {form.arOverpaymentDetails && !form.isDecisionBlocked ? (
        <ErpCallout tone="caution" size="sm" className="rounded-xl p-3">
          <p className="font-semibold text-ink">Overpayment Confirmation Required</p>
          <p className="mt-0.5 text-muted">
            If the amount changed due to a posted Credit Note or typo, reject or request changes instead of confirming.
          </p>
          <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-xs text-ink">
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]"
              checked={form.confirmOverpayment}
              onChange={(e) => form.setConfirmOverpayment(e.target.checked)}
            />
            <span>
              Confirm overpayment: Customer transferred{" "}
              <strong className="font-mono">{formatIdr(form.arOverpaymentDetails.requested_amount)}</strong> against{" "}
              <strong className="font-mono">{formatIdr(form.arOverpaymentDetails.current_open_balance)}</strong> open AR.
              Record{" "}
              <strong className="font-mono">{formatIdr(form.arOverpaymentDetails.overpayment_amount)}</strong> as
              Customer Overpayment Liability (2115).
            </span>
          </label>
        </ErpCallout>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <ErpButton
          rounded={isSheet ? "xl" : "lg"}
          disabled={isPending || form.isDecisionBlocked || form.needsOverpaymentConfirmation}
          title={
            form.decisionBlockReason ??
            (form.needsOverpaymentConfirmation
              ? "Confirm overpayment liability split before approving"
              : undefined)
          }
          onClick={() => {
            setNotesError(null);
            form.handleApprove();
          }}
          className="min-h-9 whitespace-nowrap px-3.5 disabled:opacity-40"
        >
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
          <span>
            {item.requires_single_owner_override ? "Approve (Single-Owner Override)" : "Approve"}
          </span>
        </ErpButton>

        <ErpButton
          variant="secondary"
          rounded={isSheet ? "xl" : "lg"}
          disabled={isPending || form.isDecisionBlocked}
          title={form.decisionBlockReason}
          onClick={() => handleDecisionWithNotes("REQUEST_CHANGES")}
          className="min-h-9 whitespace-nowrap border-warning/40 bg-tint-peach px-3 font-semibold text-[var(--tint-ink-peach)] hover:bg-tint-peach/90 disabled:opacity-40"
        >
          <RotateCcw className="size-3.5 shrink-0" aria-hidden />
          <span>Request Changes</span>
        </ErpButton>

        <ErpButton
          variant="danger"
          rounded={isSheet ? "xl" : "lg"}
          disabled={isPending || form.isDecisionBlocked}
          title={form.decisionBlockReason}
          onClick={() => handleDecisionWithNotes("REJECT")}
          className="min-h-9 whitespace-nowrap border-danger/40 bg-tint-rose px-3 text-[var(--tint-ink-rose)] disabled:opacity-40"
        >
          <XCircle className="size-3.5 shrink-0" aria-hidden />
          <span>Reject</span>
        </ErpButton>
      </div>
    </div>
  );
}
