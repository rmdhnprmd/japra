"use client";

import type { CashBankAccountDto, CustomerDto, SalesInvoiceDto, SalesOrderDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import {
  INVOICE_STATUS_LABELS,
  matchesInvoiceSearch,
} from "@/components/erp/sales/salesInvoiceFilters";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpListFilter } from "@/components/erp/shared/useErpListFilter";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/useErpWorkspaceBootstrap";
import * as workspaceClient from "@/lib/workspace/workspaceClient";

/**
 * Coordinates data loading, filtering, PDF downloads, print modals, and AR settlement mutations.
 */
export function useInvoicesArWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [invoices, setInvoices] = useState<SalesInvoiceDto[]>([]);
  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const printTarget = useOverlayTarget<SalesInvoiceDto>();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filter = useErpListFilter(invoices, INVOICE_STATUS_LABELS, matchesInvoiceSearch);

  const canCreateInvoice = canOperationalMutate(context, "sales.create_invoice");
  const canVerifyAr = hasWorkspacePermission(context, "sales.verify_ar");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [invRes, soRes, custRes, cbRes] = await Promise.all([
        workspaceClient.fetchSalesInvoices(branchParam),
        workspaceClient.fetchSalesOrders({ branch_id: branchParam }),
        workspaceClient.fetchCustomers(),
        workspaceClient.fetchCashBankOverview(branchParam),
      ]);
      if (!isCurrent()) return;
      if (invRes.ok && invRes.data) setInvoices(invRes.data.data);
      else handleApiError(invRes.data, "Failed to load Sales Invoices.");
      if (soRes.ok && soRes.data) {
        setOrders(soRes.data.data.filter((o) => ["CONFIRMED", "PARTIALLY_DELIVERED", "DELIVERED"].includes(o.status)));
      }
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      if (cbRes.ok && cbRes.data) {
        setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreate(payload: Omit<Parameters<typeof workspaceClient.createSalesInvoice>[0], "branch_id">) {
    return runMutation(() => workspaceClient.createSalesInvoice({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to issue Sales Invoice.",
      successNotice: "Sales Invoice issued and Accounts Receivable (1120) posted.",
      onSuccess: async () => {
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
    loading,
    submitting,
    orders,
    customers,
    accounts,
    canCreateInvoice,
    canVerifyAr,
    printTarget,
    downloadingId,
    filter,
    handleCreate,
    handleVerifyAr,
    handleRequestFallback,
    handleDownloadPdf,
  };
}
