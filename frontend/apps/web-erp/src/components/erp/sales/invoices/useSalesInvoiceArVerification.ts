"use client";

import type { CashBankAccountDto, SalesInvoiceDetailDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import type { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import {
  fetchCashBankOverview,
  requestArVerification,
  verifyInvoiceAr,
} from "@/lib/workspace/workspaceClient";

type SalesInvoiceDocumentDetail = ReturnType<typeof useErpDocumentDetail<SalesInvoiceDetailDto>>;

interface UseSalesInvoiceArVerificationOptions {
  invoice: SalesInvoiceDetailDto | null;
  isVerifiable: boolean;
  isSelfMaker: boolean;
  detail: SalesInvoiceDocumentDetail;
}

/**
 * Manages Cash/Bank account loading, AR verification panel state,
 * and settlement / TA escalation mutations for a Sales Invoice detail view.
 */
export function useSalesInvoiceArVerification({
  invoice,
  isVerifiable,
  isSelfMaker,
  detail,
}: UseSalesInvoiceArVerificationOptions) {
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [showVerifyPanel, setShowVerifyPanel] = useState(false);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);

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

  async function handleVerifyAr(allowOverpayment = false): Promise<void> {
    if (!invoice) return;
    if (isSelfMaker) {
      detail.feedback.setErrorMessage(
        "You created this invoice and cannot verify its AR receipt yourself. Use Escalate to Tenant Admin instead.",
      );
      return;
    }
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
          allow_overpayment: allowOverpayment || undefined,
          payment_proof: paymentProofFile,
        }),
      {
        errorTarget: "feedback",
        errorFallback: "Failed to verify AR settlement.",
        onSuccess: async () => {
          setShowVerifyPanel(false);
          setTransferRef("");
          setPaymentProofFile(null);
          detail.feedback.setNotice("AR settlement verified and Cash/Bank journal posted.");
          await detail.reload();
        },
      },
    );
  }

  async function handleRequestEscalation(allowOverpayment = false): Promise<void> {
    if (!invoice) return;
    await detail.runMutation(
      () =>
        requestArVerification(invoice.id, {
          amount: Number(payAmount) || invoice.remaining_balance,
          cash_bank_account_id: cashBankAccountId || undefined,
          transfer_reference: transferRef.trim() || undefined,
          allow_overpayment: allowOverpayment || undefined,
          payment_proof: paymentProofFile,
        }),
      {
        errorTarget: "feedback",
        errorFallback: "Failed to escalate AR verification to Tenant Admin.",
        onSuccess: async () => {
          setShowVerifyPanel(false);
          setPaymentProofFile(null);
          detail.feedback.setNotice(
            `AR verification escalated to Tenant Admin for ${invoice.invoice_number}.`,
          );
          await detail.reload();
        },
      },
    );
  }

  return {
    accounts,
    showVerifyPanel,
    setShowVerifyPanel,
    cashBankAccountId,
    setCashBankAccountId,
    payAmount,
    setPayAmount,
    transferRef,
    setTransferRef,
    paymentProofFile,
    setPaymentProofFile,
    handleVerifyAr,
    handleRequestEscalation,
  };
}
