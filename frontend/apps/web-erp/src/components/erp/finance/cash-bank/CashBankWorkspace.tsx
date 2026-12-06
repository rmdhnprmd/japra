"use client";

import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { Plus, Scale } from "lucide-react";
import { useCallback, useState } from "react";
import { CashBankOverviewSection } from "@/components/erp/finance/cash-bank/CashBankOverviewSection";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import type { ErpRedirectBanner } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { fetchCashBankOverview } from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = ["created_account", "created_reconciliation"] as const;
const resolveCleanHref = () => "/finance/cash-bank";

function buildCashBankRedirectBanner(
  searchParams: URLSearchParams,
): ErpRedirectBanner | null {
  const createdAccount = searchParams.get("created_account");
  if (createdAccount) {
    return {
      kind: "notice",
      text: `Cash/Bank account ${createdAccount} created.`,
    };
  }
  const createdRec = searchParams.get("created_reconciliation");
  if (createdRec) {
    return {
      kind: "notice",
      text: `Bank Reconciliation ${createdRec} statement draft created.`,
    };
  }
  return null;
}

function CashBankWorkspaceContent() {
  const {
    context,
    branchParam,
    feedback,
    redirectBanner,
  } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildCashBankRedirectBanner,
      keysToStrip: REDIRECT_PARAM_KEYS,
      resolveCleanHref,
    },
  });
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

  const { loading } = useErpAsyncLoad(loadData);

  return (
    <ErpListWorkspaceShell
      title="Cash, Bank & Reconciliations"
      description="Manage branch Cash registers and Bank accounts, import statement lines, and reconcile variances."
      headerActions={
        canMutate ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErpLinkButton href="/finance/cash-bank/accounts/create">
              <Plus className="size-3.5" aria-hidden />
              <span>New Cash / Bank Account</span>
            </ErpLinkButton>
            <ErpLinkButton
              href="/finance/cash-bank/reconciliations/create"
              variant="cta"
            >
              <Scale className="size-3.5" aria-hidden />
              <span>Start Bank Reconciliation</span>
            </ErpLinkButton>
          </div>
        ) : undefined
      }
      subNav={<FinanceSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading Cash & Bank..."
      className="space-y-6"
    >
      <CashBankOverviewSection
        accounts={accounts}
        reconciliations={reconciliations}
      />
    </ErpListWorkspaceShell>
  );
}

export function CashBankWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Cash & Bank...">
      <CashBankWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
