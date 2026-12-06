"use client";

import type { CashBankAccountDto, SalesInvoiceDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { INVOICE_STATUS_LABELS } from "@/components/erp/sales/invoices/salesInvoiceFilters";
import {
  SALES_BASE_SORT_DEFAULT_DIRS,
  type SalesBaseSortKey,
} from "@/components/erp/sales/shared/salesDocumentUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import * as workspaceClient from "@/lib/workspace/workspaceClient";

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
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const printTarget = useOverlayTarget<SalesInvoiceDto>();
  const cancelTarget = useOverlayTarget<SalesInvoiceDto>();
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filter = useErpServerListFilter(INVOICE_STATUS_LABELS, {
    branchKey: branchParam,
    defaultSortDirs: INVOICE_SORT_DEFAULT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts } = filter;

  const canCreateInvoice = canOperationalMutate(context, "sales.create_invoice");
  const canVerifyAr = hasWorkspacePermission(context, "sales.verify_ar");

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

  async function handleIssueInvoice(inv: SalesInvoiceDto) {
    await runMutation(() => workspaceClient.issueSalesInvoice(inv.id), {
      errorFallback: "Failed to issue draft Sales Invoice.",
      successNotice: `Sales Invoice ${inv.invoice_number} issued and Accounts Receivable (1120) posted.`,
      onSuccess: async () => {
        await reload();
      },
    });
  }

  function openCancelModal(inv: SalesInvoiceDto) {
    setCancelError(null);
    cancelTarget.openWith(inv);
  }

  function closeCancelModal() {
    setCancelError(null);
    cancelTarget.close();
  }

  async function handleCancelInvoice(invoiceId: string): Promise<boolean> {
    const targetNumber = cancelTarget.target?.invoice_number ?? "Sales Invoice";
    setCancelError(null);
    return runMutation(() => workspaceClient.cancelSalesInvoice(invoiceId), {
      errorFallback: "Failed to cancel draft Sales Invoice.",
      successNotice: `Draft ${targetNumber} cancelled (VOIDED).`,
      onError: (data) => {
        setCancelError(
          workspaceClient.extractApiErrorMessage(data, "Failed to cancel draft Sales Invoice."),
        );
      },
      onSuccess: async () => {
        cancelTarget.close();
        await reload();
      },
    });
  }

  async function handleVerifyAr(
    invoiceId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) {
    return runMutation(() => workspaceClient.verifyInvoiceAr(invoiceId, payload), {
      errorFallback: "Failed to verify AR settlement.",
      successNotice: "AR settlement verified and Cash/Bank journal posted.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleRequestFallback(
    inv: SalesInvoiceDto,
    fallbackPayload: { cash_bank_account_id?: string; transfer_reference: string },
  ) {
    await runMutation(
      () => workspaceClient.requestArVerification(inv.id, { amount: inv.remaining_balance, ...fallbackPayload }),
      {
        errorFallback: "Failed to escalate AR verification.",
        successNotice: "AR Verification escalated to Tenant Admin Approval Inbox.",
        onSuccess: async () => {
          await reload();
        },
      },
    );
  }

  async function handleDownloadPdf(inv: SalesInvoiceDto) {
    feedback.setErrorMessage(null);
    setDownloadingId(inv.id);
    try {
      const res = await workspaceClient.downloadSalesInvoicePdf(inv.id, `${inv.invoice_number}.pdf`);
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to download the Sales Invoice PDF.");
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return {
    currentUserId: context?.user.id,
    feedback,
    redirectBanner,
    invoices,
    loading,
    submitting,
    accounts,
    canCreateInvoice,
    canVerifyAr,
    printTarget,
    cancelTarget,
    cancelError,
    downloadingId,
    filter,
    handleIssueInvoice,
    openCancelModal,
    closeCancelModal,
    handleCancelInvoice,
    handleVerifyAr,
    handleRequestFallback,
    handleDownloadPdf,
  };
}
