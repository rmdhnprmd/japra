"use client";

import type {
  JournalEntryDto,
  PendingManualJournalApprovalDto,
} from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  extractJournalCoaOptions,
  filterJournalEntries,
  JOURNAL_ROUTES,
  type JournalStatusFilter,
  summarizeJournals,
} from "@/components/erp/finance/journals/journalUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpClientPagination } from "@/components/erp/shared/hooks/useErpPagination";
import type { ErpRedirectBanner } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadJournalsCsv,
  fetchJournals,
  reverseJournalEntry,
} from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = ["submitted_manual_journal"] as const;
const resolveCleanHref = () => JOURNAL_ROUTES.list;

function buildJournalsRedirectBanner(
  searchParams: URLSearchParams,
): ErpRedirectBanner | null {
  if (searchParams.get("submitted_manual_journal")) {
    return {
      kind: "notice",
      text: "Manual Journal routed to Approval Inbox (MANUAL_JOURNAL).",
    };
  }
  return null;
}

/**
 * Data, filtering, pagination, and reversal mutation state for the Journals workspace.
 */
export function useJournalsWorkspace() {
  const searchParams = useSearchParams();
  const initialCoa = searchParams.get("coa") ?? "";

  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    redirectBanner,
  } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildJournalsRedirectBanner,
      keysToStrip: REDIRECT_PARAM_KEYS,
      resolveCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const [entries, setEntries] = useState<JournalEntryDto[]>([]);
  const [pendingManual, setPendingManual] = useState<
    PendingManualJournalApprovalDto[]
  >([]);
  const [search, setSearchState] = useState("");
  const [sourceFilter, setSourceFilterState] = useState("");
  const [statusFilter, setStatusFilterState] =
    useState<JournalStatusFilter>("ALL");
  const [coaFilter, setCoaFilterState] = useState(initialCoa);
  const [dateFrom, setDateFromState] = useState("");
  const [dateTo, setDateToState] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);

  const canCreateJournal = canOperationalMutate(
    context,
    "finance.journal_create",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const jRes = await fetchJournals({
        branch_id: branchParam,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      if (!isCurrent()) return;
      if (jRes.ok && jRes.data) {
        setEntries(jRes.data.data);
        setPendingManual(jRes.data.pending_manual_approvals);
      } else {
        handleApiError(jRes.data, "Failed to load General Ledger.");
      }
    },
    [branchParam, dateFrom, dateTo, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const summary = useMemo(
    () => summarizeJournals(entries, pendingManual),
    [entries, pendingManual],
  );

  const coaOptions = useMemo(() => {
    const derived = extractJournalCoaOptions(entries);
    if (
      coaFilter &&
      !derived.some((option) => option.code === coaFilter)
    ) {
      return [{ code: coaFilter, name: coaFilter }, ...derived];
    }
    return derived;
  }, [entries, coaFilter]);

  const filteredEntries = useMemo(
    () =>
      filterJournalEntries(entries, {
        search,
        sourceType: sourceFilter,
        statusFilter,
        coaCode: coaFilter,
      }),
    [entries, search, sourceFilter, statusFilter, coaFilter],
  );

  const {
    pagedItems: pagedEntries,
    paginationProps,
    resetPage,
  } = useErpClientPagination(filteredEntries, {
    defaultPerPage: 20,
    itemLabel: "journals",
    disabled: submitting,
  });

  const setSearch = useCallback(
    (value: string) => {
      setSearchState(value);
      resetPage();
    },
    [resetPage],
  );

  const setSourceFilter = useCallback(
    (value: string) => {
      setSourceFilterState(value);
      resetPage();
    },
    [resetPage],
  );

  const setStatusFilter = useCallback(
    (value: JournalStatusFilter) => {
      setStatusFilterState(value);
      resetPage();
    },
    [resetPage],
  );

  const setCoaFilter = useCallback(
    (value: string) => {
      setCoaFilterState(value);
      resetPage();
    },
    [resetPage],
  );

  const setDateFrom = useCallback(
    (value: string) => {
      setDateFromState(value);
      resetPage();
    },
    [resetPage],
  );

  const setDateTo = useCallback(
    (value: string) => {
      setDateToState(value);
      resetPage();
    },
    [resetPage],
  );

  const resetFilters = useCallback(() => {
    setSearchState("");
    setSourceFilterState("");
    setStatusFilterState("ALL");
    setCoaFilterState("");
    setDateFromState("");
    setDateToState("");
    resetPage();
  }, [resetPage]);

  const isFiltered =
    search.trim().length > 0 ||
    sourceFilter !== "" ||
    statusFilter !== "ALL" ||
    coaFilter !== "" ||
    dateFrom !== "" ||
    dateTo !== "";

  const handleReverse = useCallback(
    async (journalId: string, reason: string, postingDate?: string) => {
      return runMutation(
        () =>
          reverseJournalEntry(journalId, {
            reason,
            posting_date: postingDate,
          }),
        {
          errorFallback: "Failed to post reversal journal.",
          onSuccess: async (res) => {
            feedback.setNotice(
              `Append-only Reversal ${res.data?.data.journal_number ?? ""} posted.`,
            );
            await reload();
          },
        },
      );
    },
    [runMutation, feedback, reload],
  );

  const handleExportCsv = useCallback(async () => {
    if (exportingCsv) return;
    const scopeSlug = branchParam ? "branch" : "all-branches";
    const sourceSlug = sourceFilter ? `-${sourceFilter.toLowerCase()}` : "";
    const dateSlug =
      dateFrom || dateTo ? `-${dateFrom || "start"}_to_${dateTo || "latest"}` : "";
    const filename = `journals-${scopeSlug}${sourceSlug}${dateSlug}.csv`;

    setExportingCsv(true);
    try {
      const res = await downloadJournalsCsv(
        {
          branch_id: branchParam,
          source_type: sourceFilter || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
        filename,
      );
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to export Journals CSV.");
      }
    } finally {
      setExportingCsv(false);
    }
  }, [branchParam, dateFrom, dateTo, exportingCsv, feedback, sourceFilter]);

  return {
    entries,
    pagedEntries,
    filteredCount: filteredEntries.length,
    totalEntryCount: entries.length,
    pendingManual,
    summary,
    canCreateJournal,
    loading,
    reload,
    submitting,
    exportingCsv,
    feedback,
    redirectBanner,
    paginationProps,
    filter: {
      search,
      sourceFilter,
      statusFilter,
      coaFilter,
      coaOptions,
      dateFrom,
      dateTo,
      isFiltered,
      setSearch,
      setSourceFilter,
      setStatusFilter,
      setCoaFilter,
      setDateFrom,
      setDateTo,
      resetFilters,
    },
    handleReverse,
    handleExportCsv,
  };
}
