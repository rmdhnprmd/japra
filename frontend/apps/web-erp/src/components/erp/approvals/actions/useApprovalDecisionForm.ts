"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { useState } from "react";
import type { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  approveApprovalItem,
  rejectApprovalItem,
  requestChangesApprovalItem,
} from "@/lib/workspace/workspaceClient";

const AP_SETTLEMENT_SUBJECT_TYPES = new Set([
  "AP_SETTLEMENT",
  "SUPPLIER_BILL",
  "SUPPLIER_BILL_VERIFY",
]);

interface UseApprovalDecisionFormParams {
  item: ApprovalItemDto;
  isTa: boolean;
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string, devAuditorToken?: string | null) => Promise<void> | void;
}

export function useApprovalDecisionForm({
  item,
  isTa,
  runMutation,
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
  const [confirmedOverpaymentKey, setConfirmedOverpaymentKey] = useState<string | null>(null);

  const arOverpaymentDetails =
    item.subject_details?.kind === "AR_VERIFICATION" &&
    item.subject_details.requires_overpayment_confirmation
      ? item.subject_details
      : null;
  const overpaymentConfirmKey = arOverpaymentDetails
    ? `${item.id}:${item.version}:${arOverpaymentDetails.requested_amount}:${arOverpaymentDetails.current_open_balance}`
    : null;
  const confirmOverpayment = Boolean(
    overpaymentConfirmKey && confirmedOverpaymentKey === overpaymentConfirmKey,
  );
  const needsOverpaymentConfirmation = Boolean(arOverpaymentDetails) && !confirmOverpayment;

  const isDecisionBlocked = !item.can_approve;
  const isMakerBlocked = item.is_maker && isDecisionBlocked;
  const isEscalatedTierBlocked =
    isDecisionBlocked && !item.is_maker && (item.tier_level === 2 || item.status === "ESCALATED") && !isTa;
  const decisionBlockReason = isMakerBlocked
    ? "Disabled for document maker under SoD policy"
    : isEscalatedTierBlocked
      ? "Escalated to Tenant Admin / Deputy — Tier 2 authority required"
      : isDecisionBlocked
        ? "Decision actions are unavailable for your current authority or tenant state"
        : undefined;
  const supportsEmergencySettlement =
    isTa && AP_SETTLEMENT_SUBJECT_TYPES.has(item.subject_type.toUpperCase());

  const requiresSoloPayrollPin = Boolean(
    item.is_payroll_final && item.payroll_sub_batch === "OWNER" && isTa,
  );
  const subjectLabel = item.subject_reference ?? formatEnumLabel(item.subject_type);

  function handleApprove() {
    if (isDecisionBlocked || needsOverpaymentConfirmation) return;

    const requiresOnlinePin = Boolean(
      item.requires_single_owner_override || item.is_period_reopen || requiresSoloPayrollPin,
    );

    void runMutation(
      () =>
        approveApprovalItem(item.id, {
          version: item.version,
          decision_notes: decisionNotes.trim() || undefined,
          online_pin: requiresOnlinePin ? onlinePin.trim() || undefined : undefined,
          override_reason: item.requires_single_owner_override ? decisionNotes.trim() : undefined,
          confirm_overpayment: arOverpaymentDetails ? true : undefined,
          settlement:
            supportsEmergencySettlement && includeSettlement
              ? {
                  cash_bank_account_name: settlementAccount.trim(),
                  payment_date: settlementDate,
                  transfer_reference: settlementRef.trim(),
                }
              : undefined,
        }),
      {
        errorFallback: "Failed to approve the document.",
        onError: (res) => onError(res.data, "Failed to approve the document."),
        onSuccess: async (res) => {
          const devAuditorToken = res.data.item?.auditor_oversight?.dev_auditor_token ?? null;
          await onCompleted(
            res.data.escalated
              ? "Amount exceeds the current Manager Limit — escalated automatically to the Tenant Admin."
              : `Approved ${subjectLabel}.`,
            devAuditorToken,
          );
        },
      },
    );
  }

  function handleRejectOrChanges(mode: "REJECT" | "REQUEST_CHANGES") {
    if (isDecisionBlocked) return;

    if (!decisionNotes.trim()) {
      onBeforeAction();
      onValidationError("Enter a reason or note before rejecting or requesting changes.");
      return;
    }

    void runMutation(
      () =>
        mode === "REJECT"
          ? rejectApprovalItem(item.id, {
              version: item.version,
              decision_notes: decisionNotes.trim(),
            })
          : requestChangesApprovalItem(item.id, {
              version: item.version,
              decision_notes: decisionNotes.trim(),
            }),
      {
        errorFallback: "Failed to process the decision.",
        onError: (res) => onError(res.data, "Failed to process the decision."),
        onSuccess: async () => {
          await onCompleted(
            mode === "REJECT" ? `Rejected ${subjectLabel}.` : "Sent change request to the submitter.",
          );
        },
      },
    );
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
    isDecisionBlocked,
    isEscalatedTierBlocked,
    decisionBlockReason,
    supportsEmergencySettlement,
    requiresSoloPayrollPin,
    arOverpaymentDetails,
    confirmOverpayment,
    setConfirmOverpayment: (checked: boolean) =>
      setConfirmedOverpaymentKey(checked ? overpaymentConfirmKey : null),
    needsOverpaymentConfirmation,
    handleApprove,
    handleRejectOrChanges,
  };
}
