"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { RECONCILIATION_VARIANCE_TOLERANCE } from "@/components/erp/finance/cash-bank/bankReconciliationFormUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelBankReconciliation,
  fetchBankReconciliationDetail,
  matchBankReconciliation,
} from "@/lib/workspace/workspaceClient";

export interface BankReconciliationMatchOptions {
  matchedLineIds: string[];
  createAdjustmentForDiff: boolean;
  adjustmentNotes: string;
}

export interface BankReconciliationLineStats {
  totalLines: number;
  matchedCount: number;
  unmatchedCount: number;
  totalDebit: number;
  totalCredit: number;
  netMovement: number;
}

const EMPTY_LINE_STATS: BankReconciliationLineStats = {
  totalLines: 0,
  matchedCount: 0,
  unmatchedCount: 0,
  totalDebit: 0,
  totalCredit: 0,
  netMovement: 0,
};

function computeLineStats(
  rec: BankReconciliationDetailDto | null,
): BankReconciliationLineStats {
  if (!rec) return EMPTY_LINE_STATS;

  let matchedCount = 0;
  let unmatchedCount = 0;
  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of rec.lines) {
    if (line.is_matched) {
      matchedCount += 1;
    } else {
      unmatchedCount += 1;
    }
    if (line.direction === "DEBIT") {
      totalDebit += line.amount;
    } else {
      totalCredit += line.amount;
    }
  }

  return {
    totalLines: rec.lines.length,
    matchedCount,
    unmatchedCount,
    totalDebit,
    totalCredit,
    netMovement: totalCredit - totalDebit,
  };
}

export function useBankReconciliationDetail(recId: string) {
  const detail = useErpDocumentDetail<BankReconciliationDetailDto>({
    documentId: recId,
    fetcher: fetchBankReconciliationDetail,
    errorFallback: "Failed to load Bank Reconciliation details.",
  });

  const rec = detail.data;

  const canMutate = canOperationalMutate(
    detail.context,
    "finance.reconcile_bank",
    "finance.journal_create",
    "approvals.approve_level1",
  );

  const isMatchable = Boolean(
    rec && (rec.status === "IN_PROGRESS" || rec.status === "DRAFT"),
  );
  const hasVariance = Boolean(
    rec && Math.abs(rec.difference_amount) >= RECONCILIATION_VARIANCE_TOLERANCE,
  );

  const lineStats = useMemo(() => computeLineStats(rec), [rec]);

  const unmatchedLineIds = useMemo(
    () => (rec ? rec.lines.filter((line) => !line.is_matched).map((line) => line.id) : []),
    [rec],
  );

  const syncKey = rec
    ? `${rec.id}:${rec.matched_count}:${rec.lines.length}:${rec.difference_amount}`
    : "";

  const [selectionState, setSelectionState] = useState<{
    key: string;
    selectedIds: string[];
  } | null>(null);
  const [adjOverride, setAdjOverride] = useState<{
    key: string;
    createAdj?: boolean;
    adjNotes?: string;
  } | null>(null);

  const selectedIds = useMemo(() => {
    if (!rec) return [];
    if (selectionState?.key === syncKey) {
      const unmatchedSet = new Set(unmatchedLineIds);
      return selectionState.selectedIds.filter((id) => unmatchedSet.has(id));
    }
    return unmatchedLineIds;
  }, [rec, selectionState, syncKey, unmatchedLineIds]);

  const createAdj =
    adjOverride?.key === syncKey && adjOverride.createAdj !== undefined
      ? adjOverride.createAdj
      : hasVariance;

  const adjNotes =
    adjOverride?.key === syncKey && adjOverride.adjNotes !== undefined
      ? adjOverride.adjNotes
      : rec
        ? `Bank statement adjustment ${rec.reconciliation_number}`
        : "";

  function setCreateAdj(checked: boolean) {
    setAdjOverride((prev) => ({
      key: syncKey,
      createAdj: checked,
      adjNotes: prev?.key === syncKey ? prev.adjNotes : undefined,
    }));
  }

  function setAdjNotes(notes: string) {
    setAdjOverride((prev) => ({
      key: syncKey,
      createAdj: prev?.key === syncKey ? prev.createAdj : undefined,
      adjNotes: notes,
    }));
  }

  const allUnmatchedSelected =
    unmatchedLineIds.length > 0 && selectedIds.length === unmatchedLineIds.length;
  const someUnmatchedSelected =
    selectedIds.length > 0 && selectedIds.length < unmatchedLineIds.length;

  function toggleLine(lineId: string) {
    const next = selectedIds.includes(lineId)
      ? selectedIds.filter((id) => id !== lineId)
      : [...selectedIds, lineId];
    setSelectionState({ key: syncKey, selectedIds: next });
  }

  function toggleAllUnmatched() {
    const next =
      selectedIds.length === unmatchedLineIds.length ? [] : [...unmatchedLineIds];
    setSelectionState({ key: syncKey, selectedIds: next });
  }

  const canSubmitMatch = Boolean(
    rec &&
      isMatchable &&
      canMutate &&
      !detail.submitting &&
      (!hasVariance || createAdj),
  );

  async function handleCompleteMatch(options: BankReconciliationMatchOptions) {
    if (!rec) return;

    const matches = options.matchedLineIds.map((statementLineId) => ({
      statement_line_id: statementLineId,
      journal_entry_id: null,
    }));

    await detail.runMutation(
      () =>
        matchBankReconciliation(rec.id, {
          matches,
          create_adjustment_for_diff: options.createAdjustmentForDiff,
          adjustment_notes:
            options.adjustmentNotes || `Bank statement adjustment ${rec.reconciliation_number}`,
        }),
      {
        errorFallback: "Failed to match bank reconciliation.",
        onSuccess: async (res) => {
          detail.feedback.setNotice(
            res.data?.approval_item_id
              ? "Reconciliation variance submitted to Approval Inbox (BANK_RECONCILIATION_ADJ)."
              : "Bank Statement reconciled with zero variance.",
          );
          await detail.reload();
        },
      },
    );
  }

  async function handleSubmitMatch() {
    await handleCompleteMatch({
      matchedLineIds: selectedIds,
      createAdjustmentForDiff: hasVariance && createAdj,
      adjustmentNotes: adjNotes.trim(),
    });
  }

  async function handleCancelReconciliation(): Promise<boolean> {
    if (!rec) return false;
    return detail.runMutation(() => cancelBankReconciliation(rec.id), {
      errorFallback: "Failed to cancel bank reconciliation draft.",
      successNotice: `Bank Reconciliation ${rec.reconciliation_number} cancelled.`,
      onSuccess: detail.reload,
    });
  }

  return {
    ...detail,
    canMutate,
    isMatchable,
    hasVariance,
    lineStats,
    selectedIds,
    createAdj,
    setCreateAdj,
    adjNotes,
    setAdjNotes,
    allUnmatchedSelected,
    someUnmatchedSelected,
    toggleLine,
    toggleAllUnmatched,
    canSubmitMatch,
    handleCompleteMatch,
    handleSubmitMatch,
    handleCancelReconciliation,
  };
}
