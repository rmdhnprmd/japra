"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import type { TransitionStartFunction } from "react";
import { ApprovalSettlementFields } from "@/components/erp/approvals/ApprovalSettlementFields";
import { useApprovalDecisionForm } from "@/components/erp/approvals/useApprovalDecisionForm";
import { ErpCallout } from "@/components/erp/shared/ErpCallout";
import {
  ErpButton,
  ErpFormField,
  ErpPinInput,
  ErpTextarea,
} from "@/components/erp/shared/ErpFormPrimitives";

interface ApprovalDecisionFormProps {
  item: ApprovalItemDto;
  isTa: boolean;
  isPending: boolean;
  startTransition: TransitionStartFunction;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string, devAuditorToken?: string | null) => Promise<void> | void;
}

export function ApprovalDecisionForm(props: ApprovalDecisionFormProps) {
  const { item, isTa, isPending } = props;
  const form = useApprovalDecisionForm(props);

  return (
    <div className="space-y-3 rounded-xl border border-line p-4">
      <ErpFormField
        htmlFor={`approval-decision-notes-${item.id}`}
        label={`Decision Notes${item.requires_single_owner_override ? " (Required, min. 10 characters)" : ""}`}
        size="compact"
      >
        <ErpTextarea
          id={`approval-decision-notes-${item.id}`}
          rows={2}
          value={form.decisionNotes}
          onChange={(e) => form.setDecisionNotes(e.target.value)}
          placeholder="Add approval notes, rejection reason, or revision instructions..."
          className="border-line bg-surface-2"
        />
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

      {isTa ? (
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
          disabled={isPending || !item.can_approve}
          onClick={form.handleApprove}
          className="min-h-9 px-3.5 disabled:opacity-40"
        >
          <CheckCircle2 className="size-3.5" aria-hidden />
          <span>
            {item.requires_single_owner_override ? "Approve (Single-Owner Override)" : "Approve"}
          </span>
        </ErpButton>

        <ErpButton
          variant="secondary"
          disabled={isPending}
          onClick={() => form.handleRejectOrChanges("REQUEST_CHANGES")}
          className="min-h-9 border-warning/40 bg-tint-peach px-3 font-semibold text-[var(--tint-ink-peach)] hover:bg-tint-peach/90"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          <span>Request Changes</span>
        </ErpButton>

        <ErpButton
          variant="danger"
          disabled={isPending}
          onClick={() => form.handleRejectOrChanges("REJECT")}
          className="min-h-9 border-danger/40 bg-tint-rose px-3 text-[var(--tint-ink-rose)]"
        >
          <XCircle className="size-3.5" aria-hidden />
          <span>Reject</span>
        </ErpButton>
      </div>
    </div>
  );
}
