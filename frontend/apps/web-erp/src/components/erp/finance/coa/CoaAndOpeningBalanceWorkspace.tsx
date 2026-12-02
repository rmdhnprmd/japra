"use client";

import type { CoaAccountDto, CoaAccountType, OpeningBalanceSubmissionDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { CoaAccountsTable } from "@/components/erp/finance/coa/CoaAccountsTable";
import { CreateCoaFormCard } from "@/components/erp/finance/coa/CreateCoaFormCard";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { OpeningBalanceFormCard } from "@/components/erp/finance/coa/OpeningBalanceFormCard";
import { OpeningBalanceSubmissionsCard } from "@/components/erp/finance/coa/OpeningBalanceSubmissionsCard";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  createCoaAccount,
  fetchCoaAccounts,
  fetchOpeningBalances,
  submitOpeningBalance,
} from "@/lib/workspace/workspaceClient";

export function CoaAndOpeningBalanceWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [accounts, setAccounts] = useState<CoaAccountDto[]>([]);
  const [submissions, setSubmissions] = useState<OpeningBalanceSubmissionDto[]>([]);

  const canCreateCoa = hasWorkspacePermission(
    context,
    "finance.journal_create",
    "finance.period_lock",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [coaRes, obRes] = await Promise.all([
        fetchCoaAccounts(branchParam),
        fetchOpeningBalances(branchParam),
      ]);
      if (!isCurrent()) return;
      if (coaRes.ok && coaRes.data) setAccounts(coaRes.data.data);
      else handleApiError(coaRes.data, "Failed to load COA accounts.");
      if (obRes.ok && obRes.data) setSubmissions(obRes.data.data);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreateCoa(payload: {
    code: string;
    name: string;
    account_type: CoaAccountType;
    branchScoped: boolean;
    is_interbranch_clearing: boolean;
  }) {
    return runMutation(
      () =>
        createCoaAccount({
          branch_id: payload.branchScoped ? branchParam ?? null : null,
          code: payload.code,
          name: payload.name,
          account_type: payload.account_type,
          is_interbranch_clearing: payload.is_interbranch_clearing,
        }),
      {
        errorFallback: "Failed to create COA account.",
        onSuccess: async (res) => {
          feedback.setNotice(`COA [${res.data?.data.code}] created.`);
          await reload();
        },
      },
    );
  }

  async function handleSubmitOpeningBalance(
    payload: Omit<Parameters<typeof submitOpeningBalance>[0], "branch_id">,
  ) {
    return runMutation(() => submitOpeningBalance({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to submit opening balance.",
      successNotice:
        "Opening Balance auto-balanced against 3999 Opening Balance Equity and routed to Tier 2 Approval.",
      onSuccess: reload,
    });
  }

  return (
    <ErpListWorkspaceShell
      title="Chart of Accounts & Opening Balances"
      description="Manage tenant & branch-unique COA accounts (e.g. 1101-BR01) and import Opening Balances balanced via 3999 Opening Balance Equity."
      subNav={<FinanceSubNav />}
      feedback={feedback}
      beforeContent={
        <>
          {canCreateCoa ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <CreateCoaFormCard submitting={submitting} onCreate={handleCreateCoa} />
              <OpeningBalanceFormCard
                submitting={submitting}
                onSubmit={handleSubmitOpeningBalance}
              />
            </div>
          ) : null}
          <OpeningBalanceSubmissionsCard submissions={submissions} />
        </>
      }
      loading={loading}
      loadingMessage="Loading Chart of Accounts..."
      className="space-y-6"
    >
      <CoaAccountsTable accounts={accounts} />
    </ErpListWorkspaceShell>
  );
}
