"use client";

import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { BankReconciliationFormCard } from "@/components/erp/finance/BankReconciliationFormCard";
import { CashBankAccountFormCard } from "@/components/erp/finance/CashBankAccountFormCard";
import { CashBankOverviewSection } from "@/components/erp/finance/CashBankOverviewSection";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { canOperationalMutate, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  createBankReconciliation,
  createCashBankAccount,
  fetchCashBankOverview,
  matchBankReconciliation,
} from "@/lib/workspace/workspaceClient";

export function CashBankWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [reconciliations, setReconciliations] = useState<BankReconciliationDto[]>([]);

  const branchParam = resolveBranchParam(selectedScope);
  const canMutate = canOperationalMutate(
    context,
    "finance.reconcile_bank",
    "finance.journal_create",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchCashBankOverview(branchParam);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setAccounts(res.data.accounts);
        setReconciliations(res.data.reconciliations);
      } else {
        handleApiError(res.data, "Failed to load Cash & Bank accounts.");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreateAccount(
    payload: Omit<Parameters<typeof createCashBankAccount>[0], "branch_id">,
  ) {
    return runMutation(() => createCashBankAccount({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to create Cash/Bank account.",
      onSuccess: async (res) => {
        feedback.setNotice(`Cash/Bank account ${res.data?.data.name ?? ""} created.`);
        await reload();
      },
    });
  }

  async function handleCreateRec(
    payload: Omit<Parameters<typeof createBankReconciliation>[0], "branch_id">,
  ) {
    return runMutation(() => createBankReconciliation({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to create bank reconciliation.",
      onSuccess: async () => {
        feedback.setNotice("Bank Reconciliation statement created.");
        await reload();
      },
    });
  }

  async function handleCompleteMatch(rec: BankReconciliationDto) {
    const matches = rec.lines.map((l) => ({ statement_line_id: l.id, journal_entry_id: null }));
    await runMutation(
      () =>
        matchBankReconciliation(rec.id, {
          matches,
          create_adjustment_for_diff: Math.abs(rec.difference_amount) >= 0.01,
          adjustment_notes: `Bank statement adjustment ${rec.reconciliation_number}`,
        }),
      {
        errorFallback: "Failed to match bank reconciliation.",
        onSuccess: async (res) => {
          feedback.setNotice(
            res.data?.approval_item_id
              ? "Reconciliation variance submitted to Approval Inbox (BANK_RECONCILIATION_ADJ)."
              : "Bank Statement reconciled with zero variance.",
          );
          await reload();
        },
      },
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Treasury & Bank Statements"
        title="Cash, Bank & Reconciliations"
        description="Manage branch Cash registers and Bank accounts, import statement lines, and reconcile variances."
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canMutate ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <CashBankAccountFormCard submitting={submitting} onCreate={handleCreateAccount} />
          <BankReconciliationFormCard
            accounts={accounts}
            submitting={submitting}
            onCreate={handleCreateRec}
          />
        </div>
      ) : null}

      {loading ? (
        <ErpStatusBox message="Loading Cash & Bank..." />
      ) : (
        <CashBankOverviewSection
          accounts={accounts}
          reconciliations={reconciliations}
          canMutate={canMutate}
          submitting={submitting}
          onCompleteMatch={handleCompleteMatch}
        />
      )}
    </div>
  );
}
