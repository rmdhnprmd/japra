"use client";

import type { ApBillDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import {
  AP_SORT_DEFAULT_DIRS,
  AP_STATUS_TABS,
  type ApBillSortKey,
  type ApStatusFilter,
  isApBillOverdue,
  matchesApBillSearch,
  sortApBills,
  summarizeApBills,
} from "@/components/erp/finance/ap/apBillsUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpListFilter } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpClientPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadApBillsCsv,
  escalateVerifyBill,
  fetchApBills,
  requestApEmergencySettlement,
  verifyBillThreeWay,
} from "@/lib/workspace/workspaceClient";

export type { ApBillSortKey, ApStatusFilter };

/**
 * Coordinates AP bill loading, filtering, sorting, pagination,
 * 3-way verification, and settlement mutations.
 */
export function useApWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [bills, setBills] = useState<ApBillDto[]>([]);
  const [exportingCsv, setExportingCsv] = useState(false);

  const filter = useErpListFilter(bills, AP_STATUS_TABS, matchesApBillSearch, {
    matchesStatus: (bill, status) =>
      status === "OVERDUE" ? isApBillOverdue(bill) : bill.status === status,
  });

  const sort = useErpSort<ApBillSortKey>({
    defaultDirs: AP_SORT_DEFAULT_DIRS,
  });

  const sortedBills = useMemo(
    () => sortApBills(filter.filteredItems, sort.sortKey, sort.sortDir),
    [filter.filteredItems, sort.sortDir, sort.sortKey],
  );

  const summary = useMemo(() => summarizeApBills(bills), [bills]);

  const canVerify = hasWorkspacePermission(context, "purchasing.verify_3way");
  const canEscalateVerify = canOperationalMutate(
    context,
    "purchasing.verify_3way",
    "approvals.approve_level1",
  );
  const canRequestSettlement = canOperationalMutate(
    context,
    "purchasing.pay_bill",
    "finance.pay_disbursement",
    "approvals.approve_level1",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchApBills(branchParam);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setBills(res.data.data);
      } else {
        handleApiError(res.data, "Failed to load AP bills.");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const {
    pagedItems: pagedBills,
    paginationProps,
    resetPage,
  } = useErpClientPagination(sortedBills, {
    itemLabel: "bills",
    disabled: loading || submitting,
  });

  const handleSearchChange = useCallback(
    (value: string) => {
      resetPage();
      filter.setSearch(value);
    },
    [filter, resetPage],
  );

  const handleStatusChange = useCallback(
    (status: ApStatusFilter) => {
      resetPage();
      filter.setStatusFilter(status);
    },
    [filter, resetPage],
  );

  const { toggleSort } = sort;
  const handleToggleSort = useCallback(
    (column: ApBillSortKey) => {
      resetPage();
      toggleSort(column);
    },
    [resetPage, toggleSort],
  );

  async function handleVerify(billId: string) {
    await runMutation(() => verifyBillThreeWay(billId), {
      errorFallback: "3-Way Match verification failed.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `3-Way Match verified (${res.data?.sod_path}) & AP accrual posted to GL.`,
        );
        await reload();
      },
    });
  }

  async function handleEscalateVerify(billId: string) {
    await runMutation(() => escalateVerifyBill(billId), {
      errorFallback: "Failed to escalate bill verification.",
      successNotice: "Supplier Bill escalated to Tenant Admin Approval Inbox (Path 4).",
      onSuccess: reload,
    });
  }

  async function handleRequestEmergencySettlement(bill: ApBillDto) {
    await runMutation(
      () => requestApEmergencySettlement(bill.id, { amount: bill.remaining_balance }),
      {
        errorFallback: "Failed to escalate AP emergency settlement.",
        successNotice: "Submitted to Tenant Admin Approval Inbox for Executive Emergency Settlement.",
        onSuccess: reload,
      },
    );
  }

  async function handleExportCsv() {
    setExportingCsv(true);
    feedback.setErrorMessage(null);
    try {
      const res = await downloadApBillsCsv({
        branch_id: branchParam,
        status: filter.statusFilter !== "ALL" ? filter.statusFilter : undefined,
      });
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to export AP bills CSV.");
      }
    } finally {
      setExportingCsv(false);
    }
  }

  return {
    currentUserId: context?.user.id,
    feedback,
    loading,
    reload,
    exportingCsv,
    submitting,
    canVerify,
    canEscalateVerify,
    canRequestSettlement,
    summary,
    pagedBills,
    paginationProps,
    filter: {
      ...filter,
      setSearch: handleSearchChange,
      setStatusFilter: handleStatusChange,
    },
    sort: {
      sortKey: sort.sortKey,
      sortDir: sort.sortDir,
      onToggleSort: handleToggleSort,
    },
    handleVerify,
    handleEscalateVerify,
    handleRequestEmergencySettlement,
    handleExportCsv,
  };
}
