"use client";

import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { BankReconciliationFormCard } from "@/components/erp/finance/cash-bank/BankReconciliationFormCard";
import { CashBankAccountFormCard } from "@/components/erp/finance/cash-bank/CashBankAccountFormCard";
import { CashBankOverviewSection } from "@/components/erp/finance/cash-bank/CashBankOverviewSection";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  createBankReconciliation,
  createCashBankAccount,
  fetchCashBankOverview,
  matchBankReconciliation,
} from "@/lib/workspace/workspaceClient";

export function CashBankWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [reconciliations, setReconciliations] = useState<BankReconciliationDto[]>([]);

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
      successNotice: "Bank Reconciliation statement created.",
      onSuccess: reload,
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
    <ErpListWorkspaceShell
      title="Cash, Bank & Reconciliations"
      description="Manage branch Cash registers and Bank accounts, import statement lines, and reconcile variances."
      subNav={<FinanceSubNav />}
      feedback={feedback}
      beforeContent={
        canMutate ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <CashBankAccountFormCard submitting={submitting} onCreate={handleCreateAccount} />
            <BankReconciliationFormCard
              accounts={accounts}
              submitting={submitting}
              onCreate={handleCreateRec}
            />
          </div>
        ) : null
      }
      loading={loading}
      loadingMessage="Loading Cash & Bank..."
      className="space-y-6"
    >
      <CashBankOverviewSection
        accounts={accounts}
        reconciliations={reconciliations}
        canMutate={canMutate}
        submitting={submitting}
        onCompleteMatch={handleCompleteMatch}
      />
    </ErpListWorkspaceShell>
  );
}
