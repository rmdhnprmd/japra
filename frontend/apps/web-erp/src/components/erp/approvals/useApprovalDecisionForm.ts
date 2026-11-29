"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { useState, type TransitionStartFunction } from "react";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  approveApprovalItem,
  rejectApprovalItem,
  requestChangesApprovalItem,
} from "@/lib/workspace/workspaceClient";

interface UseApprovalDecisionFormParams {
  item: ApprovalItemDto;
  isTa: boolean;
  startTransition: TransitionStartFunction;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string, devAuditorToken?: string | null) => Promise<void> | void;
}

export function useApprovalDecisionForm({
  item,
  isTa,
  startTransition,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: UseApprovalDecisionFormParams) {
  const [decisionNotes, setDecisionNotes] = useState("");
  const [onlinePin, setOnlinePin] = useState("");
  const [includeSettlement, setIncludeSettlement] = useState(false);
  const [settlementAccount, setSettlementAccount] = useState("");
  const [settlementDate, setSettlementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [settlementRef, setSettlementRef] = useState("");

  const requiresSoloPayrollPin = Boolean(
    item.is_payroll_final && item.payroll_sub_batch === "OWNER" && isTa,
  );
  const subjectLabel = item.subject_reference ?? formatEnumLabel(item.subject_type);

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
          : `Approved ${subjectLabel}.`,
        devAuditorToken,
      );
    });
  }

  function handleRejectOrChanges(mode: "REJECT" | "REQUEST_CHANGES") {
    onBeforeAction();
    if (!decisionNotes.trim()) {
      onValidationError("Enter a reason or note before rejecting or requesting changes.");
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
        mode === "REJECT" ? `Rejected ${subjectLabel}.` : "Sent change request to the submitter.",
      );
    });
  }

  return {
    decisionNotes,
    setDecisionNotes,
    onlinePin,
    setOnlinePin,
    includeSettlement,
    setIncludeSettlement,
    settlementAccount,
    setSettlementAccount,
    settlementDate,
    setSettlementDate,
    settlementRef,
    setSettlementRef,
    requiresSoloPayrollPin,
    handleApprove,
    handleRejectOrChanges,
  };
}
