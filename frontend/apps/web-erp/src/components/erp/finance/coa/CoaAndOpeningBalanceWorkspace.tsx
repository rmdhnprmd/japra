"use client";

import type { CoaAccountDto, OpeningBalanceSubmissionDto } from "@japra/api-contract";
import { Plus, Scale } from "lucide-react";
import { useCallback, useState } from "react";
import { CoaAccountsTable } from "@/components/erp/finance/coa/CoaAccountsTable";
import { CoaEditModal } from "@/components/erp/finance/coa/CoaEditModal";
import {
  CoaDeleteConfirmModal,
  CoaStatusConfirmModal,
} from "@/components/erp/finance/coa/CoaLifecycleDialogs";
import { OpeningBalanceSubmissionsCard } from "@/components/erp/finance/coa/OpeningBalanceSubmissionsCard";
import { useCoaDirectoryActions } from "@/components/erp/finance/coa/useCoaDirectoryActions";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import type { ErpRedirectBanner } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  fetchCoaAccounts,
  fetchOpeningBalances,
} from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = [
  "created_coa",
  "submitted_opening_balance",
] as const;
const resolveCleanHref = () => "/finance/coa";

function buildCoaRedirectBanner(
  searchParams: URLSearchParams,
): ErpRedirectBanner | null {
  const createdCoa = searchParams.get("created_coa");
  if (createdCoa) {
    return { kind: "notice", text: `COA [${createdCoa}] created.` };
  }
  if (searchParams.get("submitted_opening_balance") === "1") {
    return {
      kind: "notice",
      text: "Opening Balance auto-balanced against 3999 Opening Balance Equity and routed to Tier 2 Approval.",
    };
  }
  return null;
}

function CoaAndOpeningBalanceWorkspaceContent() {
  const { context, branchParam, feedback, redirectBanner } =
    useErpWorkspaceWithRedirect({
      redirect: {
        buildBanner: buildCoaRedirectBanner,
        keysToStrip: REDIRECT_PARAM_KEYS,
        resolveCleanHref,
      },
    });
  const { handleApiError } = feedback;
  const branchScope = useModuleBranchScope("finance");

  const [accounts, setAccounts] = useState<CoaAccountDto[]>([]);
  const [submissions, setSubmissions] = useState<OpeningBalanceSubmissionDto[]>([]);

  const canManageCoa = canOperationalMutate(
    context,
    "finance.journal_create",
    "finance.period_lock",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [coaRes, obRes] = await Promise.all([
        fetchCoaAccounts({ branch_id: branchParam }),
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
  const actions = useCoaDirectoryActions(feedback, reload);

  return (
    <ErpListWorkspaceShell
      title="Chart of Accounts & Opening Balances"
      description="Manage tenant & branch-unique COA accounts (e.g. 1101-BR01) and import Opening Balances balanced via 3999 Opening Balance Equity."
      headerActions={
        canManageCoa ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErpLinkButton href="/finance/coa/accounts/create">
              <Plus className="size-3.5" aria-hidden />
              <span>New COA Account</span>
            </ErpLinkButton>
            <ErpLinkButton
              href="/finance/coa/opening-balances/create"
              variant="cta"
            >
              <Scale className="size-3.5" aria-hidden />
              <span>Submit Opening Balance</span>
            </ErpLinkButton>
          </div>
        ) : undefined
      }
      subNav={<FinanceSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      beforeContent={<OpeningBalanceSubmissionsCard submissions={submissions} />}
      loading={loading}
      loadingMessage="Loading Chart of Accounts..."
      className="space-y-6"
    >
      <CoaAccountsTable
        accounts={accounts}
        canManage={canManageCoa}
        onEdit={actions.openEdit}
        onToggleStatus={actions.openStatus}
        onDelete={actions.openDelete}
      />

      <CoaEditModal
        account={actions.editingAccount}
        activeBranches={branchScope.activeBranches}
        submitting={actions.submitting}
        errorMessage={actions.errorMessage}
        onClose={actions.closeEdit}
        onSave={actions.saveEdit}
      />

      <CoaStatusConfirmModal
        account={actions.statusTarget}
        submitting={actions.submitting}
        errorMessage={actions.errorMessage}
        onClose={actions.closeStatus}
        onConfirm={actions.confirmStatus}
      />

      <CoaDeleteConfirmModal
        account={actions.deleteTarget}
        submitting={actions.submitting}
        errorMessage={actions.errorMessage}
        onClose={actions.closeDelete}
        onConfirm={actions.confirmDelete}
      />
    </ErpListWorkspaceShell>
  );
}

export function CoaAndOpeningBalanceWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Chart of Accounts...">
      <CoaAndOpeningBalanceWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
