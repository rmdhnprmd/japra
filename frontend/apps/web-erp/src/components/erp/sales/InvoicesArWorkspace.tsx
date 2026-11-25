"use client";

import type { CashBankAccountDto, CustomerDto, SalesInvoiceDto, SalesOrderDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { SalesInvoiceFormCard } from "@/components/erp/sales/SalesInvoiceFormCard";
import { SalesInvoicesList } from "@/components/erp/sales/SalesInvoicesList";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import {
  canOperationalMutate,
  hasWorkspacePermission,
  resolveBranchParam,
} from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  createSalesInvoice,
  fetchCashBankOverview,
  fetchCustomers,
  fetchSalesInvoices,
  fetchSalesOrders,
  requestArVerification,
  verifyInvoiceAr,
} from "@/lib/workspace/workspaceClient";

export function InvoicesArWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [invoices, setInvoices] = useState<SalesInvoiceDto[]>([]);
  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);

  const branchParam = resolveBranchParam(selectedScope);
  const canCreateInvoice = canOperationalMutate(context, "sales.create_invoice");
  const canVerifyAr = hasWorkspacePermission(context, "sales.verify_ar");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [invRes, soRes, custRes, cbRes] = await Promise.all([
        fetchSalesInvoices(branchParam),
        fetchSalesOrders({ branch_id: branchParam }),
        fetchCustomers(),
        fetchCashBankOverview(branchParam),
      ]);
      if (!isCurrent()) return;
      if (invRes.ok && invRes.data) setInvoices(invRes.data.data);
      else handleApiError(invRes.data, "Failed to load Sales Invoices.");
      if (soRes.ok && soRes.data) {
        setOrders(
          soRes.data.data.filter((o) =>
            ["CONFIRMED", "PARTIALLY_DELIVERED", "DELIVERED"].includes(o.status),
          ),
        );
      }
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      if (cbRes.ok && cbRes.data) {
        setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreate(
    payload: Omit<Parameters<typeof createSalesInvoice>[0], "branch_id">,
  ) {
    return runMutation(() => createSalesInvoice({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to issue Sales Invoice.",
      onSuccess: async () => {
        feedback.setNotice("Sales Invoice issued and Accounts Receivable (1120) posted.");
        await reload();
      },
    });
  }

  async function handleVerifyAr(
    invoiceId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) {
    return runMutation(() => verifyInvoiceAr(invoiceId, payload), {
      errorFallback: "Failed to verify AR settlement.",
      onSuccess: async () => {
        feedback.setNotice("AR settlement verified and Cash/Bank journal posted.");
        await reload();
      },
    });
  }

  async function handleRequestFallback(
    inv: SalesInvoiceDto,
    fallbackPayload: { cash_bank_account_id?: string; transfer_reference: string },
  ) {
    await runMutation(
      () =>
        requestArVerification(inv.id, {
          amount: inv.remaining_balance,
          ...fallbackPayload,
        }),
      {
        errorFallback: "Failed to escalate AR verification.",
        onSuccess: async () => {
          feedback.setNotice("AR Verification escalated to Tenant Admin Approval Inbox.");
          await reload();
        },
      },
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Accounts Receivable & Billing"
        title="Sales Invoices & AR Verification"
        description="Accountant/Finance-exclusive billing and AR settlement verification (blocked from SO maker for strict SoD)."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canCreateInvoice ? (
        <SalesInvoiceFormCard
          orders={orders}
          customers={customers}
          submitting={submitting}
          onCreate={handleCreate}
        />
      ) : null}

      {loading ? (
        <ErpStatusBox message="Loading Sales Invoices..." />
      ) : (
        <SalesInvoicesList
          invoices={invoices}
          accounts={accounts}
          currentUserId={context?.user.id}
          canVerifyAr={canVerifyAr}
          submitting={submitting}
          onVerifyAr={handleVerifyAr}
          onRequestFallback={handleRequestFallback}
        />
      )}
    </div>
  );
}
