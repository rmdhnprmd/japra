"use client";

import type { CashBankAccountDto, SalesInvoiceDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useInvoicesArActions } from "@/components/erp/sales/invoices/useInvoicesArActions";
import { INVOICE_STATUS_LABELS } from "@/components/erp/sales/invoices/salesInvoiceFilters";
import {
  SALES_BASE_SORT_DEFAULT_DIRS,
  type SalesBaseSortKey,
} from "@/components/erp/sales/shared/salesDocumentUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import * as workspaceClient from "@/lib/workspace/workspaceClient";
import type { SalesInvoicesSummaryDto } from "@/lib/workspace/client/salesInvoicesClient";

const REDIRECT_PARAM_KEYS = ["created", "mode"] as const;

const buildRedirectBanner = createModeRedirectBannerBuilder({
  modes: {
    draft: (created) => ({
      kind: "notice",
      text: `Sales Invoice ${created} saved as Draft (no GL posted yet).`,
    }),
  },
  fallback: (created) => ({
    kind: "notice",
    text: `Sales Invoice ${created} issued and Accounts Receivable (1120) posted.`,
  }),
});

export type InvoiceSortKey = SalesBaseSortKey | "due_date";

const INVOICE_SORT_DEFAULT_DIRS: Partial<Record<InvoiceSortKey, ErpSortDir>> = {
  ...SALES_BASE_SORT_DEFAULT_DIRS,
  due_date: "asc",
};

/**
 * Coordinates data loading, filtering, redirect banners, PDF downloads, print modals, and AR settlement mutations.
 */
export function useInvoicesArWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation, redirectBanner } =
    useErpWorkspaceWithRedirect({
      redirect: {
        buildBanner: buildRedirectBanner,
        keysToStrip: REDIRECT_PARAM_KEYS,
        resolveCleanHref: () => "/sales/invoices",
      },
    });
  const { handleApiError } = feedback;

  const [invoices, setInvoices] = useState<SalesInvoiceDto[]>([]);
  const [summary, setSummary] = useState<SalesInvoicesSummaryDto | null>(null);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const printTarget = useOverlayTarget<SalesInvoiceDto>();

  const filter = useErpServerListFilter(INVOICE_STATUS_LABELS, {
    branchKey: branchParam,
    defaultSortDirs: INVOICE_SORT_DEFAULT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts } = filter;

  const canCreateInvoice = canOperationalMutate(context, "sales.create_invoice");
  const canVerifyAr = canOperationalMutate(context, "sales.verify_ar");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [invRes, cbRes] = await Promise.all([
        workspaceClient.fetchSalesInvoices({
          branch_id: branchParam,
          status: filter.statusFilter,
          q: filter.debouncedSearch,
          page: filter.page,
          per_page: filter.perPage,
          sort: filter.sortKey,
          dir: filter.sortDir,
        }),
        workspaceClient.fetchCashBankOverview(branchParam),
      ]);
      if (!isCurrent()) return;
      if (invRes.ok && invRes.data) {
        setInvoices(invRes.data.data);
        setSummary(invRes.data.summary ?? null);
        setPaginationMeta(invRes.data.pagination ?? null);
        setStatusCounts(invRes.data.status_counts ?? null);
      } else {
        handleApiError(invRes.data, "Failed to load Sales Invoices.");
      }
      if (cbRes.ok && cbRes.data) {
        setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      }
    },
    [
      branchParam,
      filter.statusFilter,
      filter.debouncedSearch,
      filter.page,
      filter.perPage,
      filter.sortKey,
      filter.sortDir,
      setPaginationMeta,
      setStatusCounts,
      handleApiError,
    ],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(
    () =>
      workspaceClient.downloadSalesInvoicesCsv({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        sort: filter.sortKey,
        dir: filter.sortDir,
      }),
    [
      branchParam,
      filter.statusFilter,
      filter.debouncedSearch,
      filter.sortKey,
      filter.sortDir,
    ],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to export Sales Invoices CSV.",
  });

  const actions = useInvoicesArActions({
    feedback,
    runMutation,
    reload,
  });

  return {
    currentUserId: context?.user.id,
    feedback,
    redirectBanner,
    invoices,
    summary,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    submitting,
    accounts,
    canCreateInvoice,
    canVerifyAr,
    printTarget,
    filter,
    ...actions,
  };
}
