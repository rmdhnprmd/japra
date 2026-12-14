"use client";

import { type FormEvent, useCallback, useState } from "react";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { extractApiErrorMessage, submitApprovalRequest } from "@/lib/workspace/workspaceClient";
import {
  DEFAULT_APPROVAL_AMOUNT,
  DEFAULT_APPROVAL_SUBJECT_TYPE,
  getApprovalSubjectMeta,
  validateSubmitApprovalDraft,
} from "./submitApprovalConfig";

const SUBMIT_FALLBACK_ERROR = "Failed to submit the document for approval.";

interface UseSubmitApprovalFormParams {
  selectedBranchId: string;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSubmitted: () => Promise<void> | void;
}

export function useSubmitApprovalForm({
  selectedBranchId,
  onBeforeSubmit,
  onError,
  onSubmitted,
}: UseSubmitApprovalFormParams) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });

  const [subjectType, setSubjectTypeState] = useState(DEFAULT_APPROVAL_SUBJECT_TYPE);
  const [reference, setReferenceState] = useState("");
  const [amount, setAmountState] = useState(DEFAULT_APPROVAL_AMOUNT);
  const [summary, setSummaryState] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const subjectMeta = getApprovalSubjectMeta(subjectType);
  const trimmedAmount = amount.trim();
  const parsedAmount = trimmedAmount === "" ? Number.NaN : Number(trimmedAmount);
  const isAmountValid = Number.isFinite(parsedAmount) && parsedAmount >= 0;
  const isReady = summary.trim().length > 0 && isAmountValid;

  const setSubjectType = useCallback(
    (next: string) => {
      setSubjectTypeState(next);
      if (formError) setFormError(null);
    },
    [formError],
  );

  const setReference = useCallback(
    (next: string) => {
      setReferenceState(next);
      if (formError) setFormError(null);
    },
    [formError],
  );

  const setAmount = useCallback(
    (next: string) => {
      setAmountState(next);
      if (formError) setFormError(null);
    },
    [formError],
  );

  const setSummary = useCallback(
    (next: string) => {
      setSummaryState(next);
      if (formError) setFormError(null);
    },
    [formError],
  );

  const reset = useCallback(() => {
    setSubjectTypeState(DEFAULT_APPROVAL_SUBJECT_TYPE);
    setReferenceState("");
    setAmountState(DEFAULT_APPROVAL_AMOUNT);
    setSummaryState("");
    setFormError(null);
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validation = validateSubmitApprovalDraft({ summary, amount });
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setFormError(null);
    await runMutation(
      () =>
        submitApprovalRequest({
          branch_id: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
          subject_type: subjectType,
          subject_reference: reference.trim() || undefined,
          subject_summary: validation.trimmedSummary,
          amount: validation.parsedAmount,
        }),
      {
        errorFallback: SUBMIT_FALLBACK_ERROR,
        onError: (res) => {
          setFormError(extractApiErrorMessage(res.data, SUBMIT_FALLBACK_ERROR));
          onError(res.data, SUBMIT_FALLBACK_ERROR);
        },
        onSuccess: onSubmitted,
      },
    );
  }

  return {
    subjectType,
    setSubjectType,
    reference,
    setReference,
    amount,
    setAmount,
    summary,
    setSummary,
    formError,
    isPending,
    subjectMeta,
    parsedAmount,
    isAmountValid,
    isReady,
    reset,
    handleSubmit,
  };
}
