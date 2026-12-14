"use client";

import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import type { ErpRedirectBanner } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  extractApiErrorMessage,
  fetchCashBankOverview,
  transferCashBankFunds,
  updateCashBankAccount,
  updateCashBankAccountStatus,
} from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = ["created_account", "created_reconciliation"] as const;
const resolveCleanHref = () => "/finance/cash-bank";

function buildCashBankRedirectBanner(searchParams: URLSearchParams): ErpRedirectBanner | null {
  const createdAccount = searchParams.get("created_account");
  if (createdAccount) {
    return { kind: "notice", text: `Cash/Bank account ${createdAccount} created.` };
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

/**
 * Data + permission + mutation state for the Cash & Bank overview workspace.
 */
export function useCashBankWorkspace() {
  const { context, branchParam, feedback, redirectBanner } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildCashBankRedirectBanner,
      keysToStrip: REDIRECT_PARAM_KEYS,
      resolveCleanHref,
    },
  });
  const { handleApiError, setNotice, setErrorMessage, clearFeedback } = feedback;

  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [reconciliations, setReconciliations] = useState<BankReconciliationDto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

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

  const handleSaveAccount = useCallback(
    async (
      accountId: string,
      payload: { name: string; bank_name?: string | null; account_number?: string | null },
    ): Promise<boolean> => {
      setSubmitting(true);
      setModalError(null);
      clearFeedback();
      try {
        const res = await updateCashBankAccount(accountId, payload);
        if (!res.ok) {
          setModalError(extractApiErrorMessage(res.data, "Failed to update Cash/Bank account."));
          return false;
        }
        setNotice(`Account "${res.data.data.name}" updated.`);
        await reload();
        return true;
      } finally {
        setSubmitting(false);
      }
    },
    [clearFeedback, reload, setNotice],
  );

  const handleToggleAccountStatus = useCallback(
    async (account: CashBankAccountDto, nextActive: boolean): Promise<boolean> => {
      setSubmitting(true);
      setModalError(null);
      clearFeedback();
      try {
        const res = await updateCashBankAccountStatus(account.id, nextActive);
        if (!res.ok) {
          const msg = extractApiErrorMessage(
            res.data,
            nextActive ? "Failed to reactivate account." : "Failed to archive account.",
          );
          setModalError(msg);
          setErrorMessage(msg);
          return false;
        }
        setNotice(
          nextActive
            ? `Account "${account.name}" reactivated.`
            : `Account "${account.name}" archived.`,
        );
        await reload();
        return true;
      } finally {
        setSubmitting(false);
      }
    },
    [clearFeedback, reload, setErrorMessage, setNotice],
  );

  const handleTransferFunds = useCallback(
    async (payload: {
      branch_id?: string;
      source_account_id: string;
      destination_account_id: string;
      amount: number;
      transfer_date?: string;
      reference?: string;
      notes?: string;
    }): Promise<boolean> => {
      setSubmitting(true);
      setModalError(null);
      clearFeedback();
      try {
        const res = await transferCashBankFunds(payload);
        if (!res.ok) {
          setModalError(extractApiErrorMessage(res.data, "Failed to post internal transfer."));
          return false;
        }
        setNotice(`Internal fund transfer posted (${res.data.journal_number}).`);
        await reload();
        return true;
      } finally {
        setSubmitting(false);
      }
    },
    [clearFeedback, reload, setNotice],
  );

  return {
    accounts,
    reconciliations,
    canMutate,
    loading,
    submitting,
    modalError,
    setModalError,
    reload,
    feedback,
    redirectBanner,
    handleSaveAccount,
    handleToggleAccountStatus,
    handleTransferFunds,
  };
}
