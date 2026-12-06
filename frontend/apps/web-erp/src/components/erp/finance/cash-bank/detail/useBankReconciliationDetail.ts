"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import type { BankReconciliationMatchOptions } from "@/components/erp/finance/cash-bank/BankStatementLinesPanel";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchBankReconciliationDetail,
  matchBankReconciliation,
} from "@/lib/workspace/workspaceClient";

export function useBankReconciliationDetail(recId: string) {
  const detail = useErpDocumentDetail<BankReconciliationDetailDto>({
    documentId: recId,
    fetcher: fetchBankReconciliationDetail,
    errorFallback: "Failed to load Bank Reconciliation details.",
  });

  const canMutate = canOperationalMutate(
    detail.context,
    "finance.reconcile_bank",
    "finance.journal_create",
    "approvals.approve_level1",
  );

  async function handleCompleteMatch(options: BankReconciliationMatchOptions) {
    const rec = detail.data;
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

  return {
    ...detail,
    canMutate,
    handleCompleteMatch,
  };
}
