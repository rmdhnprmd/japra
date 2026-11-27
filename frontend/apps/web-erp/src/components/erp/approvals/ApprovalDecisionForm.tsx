"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useState, type TransitionStartFunction } from "react";
import {
  approveApprovalItem,
  rejectApprovalItem,
  requestChangesApprovalItem,
} from "@/lib/workspace/workspaceClient";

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

export function ApprovalDecisionForm({
  item,
  isTa,
  isPending,
  startTransition,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: ApprovalDecisionFormProps) {
  const [decisionNotes, setDecisionNotes] = useState("");
  const [onlinePin, setOnlinePin] = useState("");
  const [includeSettlement, setIncludeSettlement] = useState(false);
  const [settlementAccount, setSettlementAccount] = useState("");
  const [settlementDate, setSettlementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [settlementRef, setSettlementRef] = useState("");

  const requiresSoloPayrollPin = Boolean(
    item.is_payroll_final && item.payroll_sub_batch === "OWNER" && isTa,
  );

  function handleApprove() {
    onBeforeAction();
    startTransition(async () => {
      const requiresOnlinePin = Boolean(
        item.requires_single_owner_override || item.is_period_reopen || requiresSoloPayrollPin,
      );
      const res = await approveApprovalItem(item.id, {
        version: item.version,
        decision_notes: decisionNotes.trim() || undefined,
        online_pin: requiresOnlinePin ? onlinePin.trim() || undefined : undefined,
        override_reason: item.requires_single_owner_override ? decisionNotes.trim() : undefined,
        settlement: includeSettlement
          ? {
              cash_bank_account_name: settlementAccount.trim(),
              payment_date: settlementDate,
              transfer_reference: settlementRef.trim(),
            }
          : undefined,
      });
      if (!res.ok) {
        onError(res.data, "Failed to approve the document.");
        return;
      }

      const devAuditorToken = res.data.item?.auditor_oversight?.dev_auditor_token ?? null;
      await onCompleted(
        res.data.escalated
          ? "Amount exceeds the current Manager Limit — escalated automatically to the Tenant Admin."
          : `Approved ${item.subject_reference ?? item.subject_type}.`,
        devAuditorToken,
      );
    });
  }

  function handleRejectOrChanges(mode: "REJECT" | "REQUEST_CHANGES") {
    onBeforeAction();
    if (!decisionNotes.trim()) {
      onValidationError(
        "Enter a reason or note before rejecting or requesting changes.",
      );
      return;
    }
    startTransition(async () => {
      const res =
        mode === "REJECT"
          ? await rejectApprovalItem(item.id, {
              version: item.version,
              decision_notes: decisionNotes.trim(),
            })
          : await requestChangesApprovalItem(item.id, {
              version: item.version,
              decision_notes: decisionNotes.trim(),
            });

      if (!res.ok) {
        onError(res.data, "Failed to process the decision.");
        return;
      }

      await onCompleted(
        mode === "REJECT"
          ? `Rejected ${item.subject_reference ?? item.subject_type}.`
          : "Sent change request to the submitter.",
      );
    });
  }

  return (
    <div className="space-y-3 rounded-xl border border-line p-4">
      <label className="block text-[11.5px] font-semibold text-ink">
        Decision Notes {item.requires_single_owner_override ? "(Required, min. 10 characters)" : ""}
      </label>
      <textarea
        rows={2}
        value={decisionNotes}
        onChange={(e) => setDecisionNotes(e.target.value)}
        placeholder="Add approval notes, rejection reason, or revision instructions..."
        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
      />

      {item.requires_single_owner_override || item.is_period_reopen || requiresSoloPayrollPin ? (
        <div>
          <label className="block text-[11.5px] font-semibold text-ink">
            {item.is_period_reopen
              ? "Tenant Admin Online PIN (48-Hour Period Reopen)"
              : requiresSoloPayrollPin
                ? "Tenant Admin Online PIN (Owner Payroll — required for Light profile)"
                : "Tenant Admin Online PIN (Single-Owner Override)"}
          </label>
          <input
            type="password"
            inputMode="numeric"
            value={onlinePin}
            onChange={(e) => setOnlinePin(e.target.value)}
            placeholder="6–8 digit TA Online PIN"
            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink"
          />
        </div>
      ) : null}

      {item.auditor_oversight?.requires_auditor_oversight ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-2.5 text-[11.5px] text-ink">
          <p className="font-semibold">Awaiting External Auditor Signature (256-bit One-Time Link)</p>
          <p className="mt-0.5 text-muted">
            Under Solo-Admin Strict mode, an External Auditor must approve this Owner Payroll sub-batch via the 24-hour link before disbursement.
          </p>
        </div>
      ) : null}

      {isTa ? (
        <div className="space-y-2 border-t border-line pt-2">
          <label className="flex items-center gap-2 text-[11.5px] font-medium text-ink">
            <input
              type="checkbox"
              checked={includeSettlement}
              onChange={(e) => setIncludeSettlement(e.target.checked)}
            />
            <span>Include Cash/Bank Disbursement Form (Executive Emergency Settlement)</span>
          </label>
          {includeSettlement ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={settlementAccount}
                onChange={(e) => setSettlementAccount(e.target.value)}
                placeholder="Branch Cash/Bank Account"
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
              />
              <input
                type="date"
                value={settlementDate}
                onChange={(e) => setSettlementDate(e.target.value)}
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
              />
              <input
                type="text"
                value={settlementRef}
                onChange={(e) => setSettlementRef(e.target.value)}
                placeholder="Bank Transfer Reference Number"
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink sm:col-span-2"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={isPending || !item.can_approve}
          onClick={handleApprove}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:opacity-90 disabled:opacity-40"
        >
          <CheckCircle2 className="size-3.5" aria-hidden />
          <span>
            {item.requires_single_owner_override ? "Approve (Single-Owner Override)" : "Approve"}
          </span>
        </button>

        <button
          type="button"
          disabled={isPending}
          onClick={() => handleRejectOrChanges("REQUEST_CHANGES")}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-warning/40 bg-tint-peach px-3 text-xs font-semibold text-[var(--tint-ink-peach)]"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          <span>Request Changes</span>
        </button>

        <button
          type="button"
          disabled={isPending}
          onClick={() => handleRejectOrChanges("REJECT")}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-danger/40 bg-tint-rose px-3 text-xs font-semibold text-[var(--tint-ink-rose)]"
        >
          <XCircle className="size-3.5" aria-hidden />
          <span>Reject</span>
        </button>
      </div>
    </div>
  );
}
