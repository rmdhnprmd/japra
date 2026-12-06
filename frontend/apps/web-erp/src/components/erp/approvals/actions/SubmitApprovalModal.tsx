"use client";

import { type FormEvent, useState } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpModalFooter, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { extractApiErrorMessage, submitApprovalRequest } from "@/lib/workspace/workspaceClient";

const SUBJECT_TYPES = [
  "PURCHASE_ORDER",
  "SUPPLIER_BILL",
  "SALES_ORDER",
  "CREDIT_NOTE",
  "STOCK_OPNAME",
  "BRANCH_TRANSFER",
  "MANUAL_JOURNAL",
  "BANK_RECONCILIATION",
  "PAYROLL_FINAL",
  "PERIOD_REOPEN",
];

interface SubmitApprovalModalProps {
  open: boolean;
  selectedBranchId: string;
  onClose: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSubmitted: () => Promise<void> | void;
}

export function SubmitApprovalModal({
  open,
  selectedBranchId,
  onClose,
  onBeforeSubmit,
  onError,
  onSubmitted,
}: SubmitApprovalModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      panelClassName="w-full max-w-md"
      ariaLabel="Submit Document for Approval"
    >
      <SubmitApprovalModalContent
        selectedBranchId={selectedBranchId}
        onClose={onClose}
        onBeforeSubmit={onBeforeSubmit}
        onError={onError}
        onSubmitted={onSubmitted}
      />
    </ErpModal>
  );
}

function SubmitApprovalModalContent({
  selectedBranchId,
  onClose,
  onBeforeSubmit,
  onError,
  onSubmitted,
}: Omit<SubmitApprovalModalProps, "open">) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [submitType, setSubmitType] = useState("PURCHASE_ORDER");
  const [submitRef, setSubmitRef] = useState("");
  const [submitSummary, setSubmitSummary] = useState("");
  const [submitAmount, setSubmitAmount] = useState("1500000");
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedSummary = submitSummary.trim();
    if (!trimmedSummary) {
      setFormError("Document Summary is required and cannot be blank.");
      return;
    }

    const parsedAmount = Number(submitAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setFormError("Amount must be a valid non-negative number.");
      return;
    }

    setFormError(null);
    await runMutation(
      () =>
        submitApprovalRequest({
          branch_id: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
          subject_type: submitType,
          subject_reference: submitRef.trim() || undefined,
          subject_summary: trimmedSummary,
          amount: parsedAmount,
        }),
      {
        errorFallback: "Failed to submit the document for approval.",
        onError: (res) => {
          const fallback = "Failed to submit the document for approval.";
          setFormError(extractApiErrorMessage(res.data, fallback));
          onError(res.data, fallback);
        },
        onSuccess: onSubmitted,
      },
    );
  }

  return (
    <ErpModalFrame
      title="Submit Document for Approval"
      onClose={onClose}
      closeDisabled={isPending}
      closeIconOnly
      align="center"
      scrollable={false}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
        {formError ? (
          <ErpCallout tone="danger" size="sm" role="alert">
            {formError}
          </ErpCallout>
        ) : null}

        <ErpFormField htmlFor="submit-approval-type" label="Transaction Type">
          <ErpSelect
            id="submit-approval-type"
            value={submitType}
            onChange={(e) => {
              setSubmitType(e.target.value);
              setFormError(null);
            }}
          >
            {SUBJECT_TYPES.map((st) => (
              <option key={st} value={st}>
                {formatEnumLabel(st)}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="submit-approval-ref" label="Reference Number (optional)">
          <ErpInput
            id="submit-approval-ref"
            type="text"
            mono
            value={submitRef}
            onChange={(e) => setSubmitRef(e.target.value)}
            placeholder="PO-2026-0099"
          />
        </ErpFormField>

        <ErpFormField htmlFor="submit-approval-amount" label="Amount (IDR)" required>
          <ErpInput
            id="submit-approval-amount"
            type="number"
            min={0}
            required
            mono
            value={submitAmount}
            onChange={(e) => setSubmitAmount(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="submit-approval-summary" label="Document Summary" required>
          <ErpTextarea
            id="submit-approval-summary"
            rows={2}
            required
            value={submitSummary}
            onChange={(e) => {
              setSubmitSummary(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="Branch operational stock purchase..."
          />
        </ErpFormField>

        <ErpModalFooter
          onCancel={onClose}
          submitting={isPending}
          submitLabel={isPending ? "Submitting..." : "Submit to Inbox"}
        />
      </form>
    </ErpModalFrame>
  );
}
