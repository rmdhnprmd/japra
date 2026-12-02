"use client";

import type { CashBankAccountDto, SalesInvoiceDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import {
  INVOICE_STATUS_LABELS,
  matchesInvoiceSearch,
} from "@/components/erp/sales/invoices/salesInvoiceFilters";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpListFilter } from "@/components/erp/shared/hooks/useErpListFilter";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import * as workspaceClient from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = ["created"] as const;

const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) =>
    `Sales Invoice ${created} issued and Accounts Receivable (1120) posted.`,
);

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
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filter = useErpListFilter(invoices, INVOICE_STATUS_LABELS, matchesInvoiceSearch);

  const canCreateInvoice = canOperationalMutate(context, "sales.create_invoice");
  const canVerifyAr = hasWorkspacePermission(context, "sales.verify_ar");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [invRes, cbRes] = await Promise.all([
        workspaceClient.fetchSalesInvoices(branchParam),
        workspaceClient.fetchCashBankOverview(branchParam),
      ]);
      if (!isCurrent()) return;
      if (invRes.ok && invRes.data) setInvoices(invRes.data.data);
      else handleApiError(invRes.data, "Failed to load Sales Invoices.");
      if (cbRes.ok && cbRes.data) {
        setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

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
    loading,
    submitting,
    accounts,
    canCreateInvoice,
    canVerifyAr,
    printTarget,
    downloadingId,
    filter,
    handleVerifyAr,
    handleRequestFallback,
    handleDownloadPdf,
  };
}
