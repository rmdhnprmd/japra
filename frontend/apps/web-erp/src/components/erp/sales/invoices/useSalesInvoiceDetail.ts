"use client";

import type { CashBankAccountDto, SalesInvoiceDetailDto } from "@japra/api-contract";
import { useCallback, useEffect, useMemo, useState } from "react";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchCashBankOverview,
  fetchSalesInvoiceDetail,
  requestArVerification,
  verifyInvoiceAr,
} from "@/lib/workspace/workspaceClient";

export function useSalesInvoiceDetail(invoiceId: string) {
  const detail = useErpDocumentDetail<SalesInvoiceDetailDto>({
    documentId: invoiceId,
    fetcher: fetchSalesInvoiceDetail,
    errorFallback: "Failed to load Sales Invoice details.",
  });

  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [showVerifyPanel, setShowVerifyPanel] = useState(false);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  const printTarget = useOverlayTarget<SalesInvoiceDetailDto>();
  const invoice = detail.data;

  const canVerifyAr = hasWorkspacePermission(detail.context, "sales.verify_ar");
  const canCreateCreditNote = canOperationalMutate(detail.context, "sales.create_order");

  const isVerifiable = Boolean(
    invoice &&
      (invoice.status === "ISSUED" || invoice.status === "PARTIALLY_PAID") &&
      invoice.remaining_balance > 0.01,
  );

  const loadAccounts = useCallback(async (branchId: string) => {
    const res = await fetchCashBankOverview(branchId);
    if (res.ok && res.data) {
      const active = res.data.accounts.filter((a) => a.is_active !== false);
      setAccounts(active);
      setCashBankAccountId((prev) => prev || active[0]?.id || "");
    }
  }, []);

  useEffect(() => {
    if (invoice?.branch_id && isVerifiable) {
      const branchId = invoice.branch_id;
      const remaining = String(invoice.remaining_balance);
      const timer = setTimeout(() => {
        void loadAccounts(branchId);
        setPayAmount(remaining);
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [invoice?.branch_id, invoice?.remaining_balance, isVerifiable, loadAccounts]);

  const subtotal = useMemo(
    () =>
      invoice ? invoice.lines.reduce((sum, l) => sum + l.qty * l.unit_price, 0) : 0,
    [invoice],
  );
  const { taxAmount } = useMemo(
    () => computeDocumentCardAmounts(invoice?.total_amount ?? 0, subtotal),
    [invoice?.total_amount, subtotal],
  );

  async function handleVerifyAr(): Promise<void> {
    if (!invoice) return;
    if (!cashBankAccountId || !transferRef.trim()) {
      detail.feedback.setErrorMessage("Select a Cash/Bank account and enter a transfer reference.");
      return;
    }

    await detail.runMutation(
      () =>
        verifyInvoiceAr(invoice.id, {
          amount: Number(payAmount) || invoice.remaining_balance,
          cash_bank_account_id: cashBankAccountId,
          transfer_reference: transferRef.trim(),
        }),
      {
        errorFallback: "Failed to verify AR settlement.",
        onSuccess: async () => {
          setShowVerifyPanel(false);
          setTransferRef("");
          detail.feedback.setNotice("AR settlement verified and Cash/Bank journal posted.");
          await detail.reload();
        },
      },
    );
  }

  async function handleRequestEscalation(): Promise<void> {
    if (!invoice) return;
    await detail.runMutation(
      () =>
        requestArVerification(invoice.id, {
          amount: Number(payAmount) || invoice.remaining_balance,
          cash_bank_account_id: cashBankAccountId || undefined,
          transfer_reference: transferRef.trim() || undefined,
        }),
      {
        errorFallback: "Failed to escalate AR verification to Tenant Admin.",
        onSuccess: async () => {
          setShowVerifyPanel(false);
          detail.feedback.setNotice(
            `AR verification escalated to Tenant Admin for ${invoice.invoice_number}.`,
          );
          await detail.reload();
        },
      },
    );
  }

  return {
    ...detail,
    invoice,
    accounts,
    showVerifyPanel,
    setShowVerifyPanel,
    cashBankAccountId,
    setCashBankAccountId,
    payAmount,
    setPayAmount,
    transferRef,
    setTransferRef,
    printTarget,
    canVerifyAr,
    canCreateCreditNote,
    isVerifiable,
    subtotal,
    taxAmount,
    handleVerifyAr,
    handleRequestEscalation,
  };
}
