"use client";

import type { CoaAccountDto, CoaAccountType, OpeningBalanceSubmissionDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { CoaAccountsTable } from "@/components/erp/finance/CoaAccountsTable";
import { CreateCoaFormCard } from "@/components/erp/finance/CreateCoaFormCard";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { OpeningBalanceFormCard } from "@/components/erp/finance/OpeningBalanceFormCard";
import { OpeningBalanceSubmissionsCard } from "@/components/erp/finance/OpeningBalanceSubmissionsCard";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  createCoaAccount,
  fetchCoaAccounts,
  fetchOpeningBalances,
  submitOpeningBalance,
} from "@/lib/workspace/workspaceClient";

export function CoaAndOpeningBalanceWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [accounts, setAccounts] = useState<CoaAccountDto[]>([]);
  const [submissions, setSubmissions] = useState<OpeningBalanceSubmissionDto[]>([]);

  const branchParam = resolveBranchParam(selectedScope);
  const perms = context?.user.permissions ?? [];
  const canCreateCoa = Boolean(
    context && (perms.includes("finance.journal_create") || perms.includes("finance.period_lock")),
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
      onSuccess: async () => {
        feedback.setNotice(
          "Opening Balance auto-balanced against 3999 Opening Balance Equity and routed to Tier 2 Approval.",
        );
        await reload();
      },
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="General Ledger Foundation"
        title="Chart of Accounts & Opening Balances"
        description="Manage tenant & branch-unique COA accounts (e.g. 1101-BR01) and import Opening Balances balanced via 3999 Opening Balance Equity."
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canCreateCoa ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <CreateCoaFormCard submitting={submitting} onCreate={handleCreateCoa} />
          <OpeningBalanceFormCard submitting={submitting} onSubmit={handleSubmitOpeningBalance} />
        </div>
      ) : null}

      <OpeningBalanceSubmissionsCard submissions={submissions} />

      {loading ? (
        <ErpStatusBox message="Loading Chart of Accounts..." />
      ) : (
        <CoaAccountsTable accounts={accounts} />
      )}
    </div>
  );
}
