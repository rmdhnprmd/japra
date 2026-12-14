"use client";

import type {
  CoaAccountDto,
  CoaAccountType,
  OpeningBalanceSubmissionDto,
} from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import {
  COA_ROUTES,
  filterCoaAccounts,
  groupCoaAccountsByType,
  summarizeCoaWorkspace,
} from "@/components/erp/finance/coa/coaUtils";
import { useCoaDirectoryActions } from "@/components/erp/finance/coa/useCoaDirectoryActions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import type { ErpRedirectBanner } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  type CoaStatusFilter,
  downloadCoaCsv,
  fetchCoaAccounts,
  fetchOpeningBalances,
} from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = [
  "created_coa",
  "submitted_opening_balance",
] as const;

const resolveCleanHref = () => COA_ROUTES.list;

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

/**
 * Data loading, filtering, grouping, and lifecycle action state for the
 * Chart of Accounts & Opening Balances workspace.
 */
export function useCoaWorkspace() {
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
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CoaStatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<CoaAccountType | "">("");
  const [exportingCsv, setExportingCsv] = useState(false);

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

  const branchNameById = useMemo(
    () => new Map(branchScope.activeBranches.map((branch) => [branch.id, branch.name])),
    [branchScope.activeBranches],
  );

  const summary = useMemo(
    () => summarizeCoaWorkspace(accounts, submissions),
    [accounts, submissions],
  );

  const filteredAccounts = useMemo(
    () =>
      filterCoaAccounts(accounts, {
        search,
        statusFilter,
        typeFilter,
      }),
    [accounts, search, statusFilter, typeFilter],
  );

  const groupedAccounts = useMemo(
    () => groupCoaAccountsByType(filteredAccounts),
    [filteredAccounts],
  );

  const isFiltered =
    search.trim().length > 0 || statusFilter !== "all" || typeFilter !== "";

  const resetFilters = useCallback(() => {
    setSearch("");
    setStatusFilter("all");
    setTypeFilter("");
  }, []);

  const handleExportCsv = useCallback(async () => {
    setExportingCsv(true);
    feedback.setErrorMessage(null);
    try {
      const res = await downloadCoaCsv({
        branch_id: branchParam,
        status: statusFilter,
        account_type: typeFilter || undefined,
      });
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to export Chart of Accounts CSV.");
      }
    } finally {
      setExportingCsv(false);
    }
  }, [branchParam, feedback, statusFilter, typeFilter]);

  return {
    accounts,
    submissions,
    summary,
    groupedAccounts,
    filteredCount: filteredAccounts.length,
    totalAccountCount: accounts.length,
    canManageCoa,
    activeBranches: branchScope.activeBranches,
    branchNameById,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    feedback,
    redirectBanner,
    filter: {
      search,
      statusFilter,
      typeFilter,
      isFiltered,
      setSearch,
      setStatusFilter,
      setTypeFilter,
      resetFilters,
    },
    actions,
  };
}
