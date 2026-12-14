"use client";

import type { ApBillDetailDto, CashBankAccountDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import {
  escalateVerifyBill,
  fetchApBillDetail,
  payApBill,
  requestApEmergencySettlement,
  verifyBillThreeWay,
} from "@/lib/workspace/workspaceClient";

export function useApBillDetail(billId: string) {
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [isPayOpen, setIsPayOpen] = useState(false);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);

  const fetcher = useCallback(async (id: string) => {
    const res = await fetchApBillDetail(id);
    if (res.ok && res.data) {
      setAccounts(res.data.cash_bank_accounts);
    }
    return res;
  }, []);

  const detail = useErpDocumentDetail<ApBillDetailDto>({
    documentId: billId,
    fetcher,
    errorFallback: "Failed to load AP Bill details.",
  });

  const bill = detail.data;
  const isPendingVerification = bill?.status === "PENDING_VERIFICATION";
  const isPayable = Boolean(bill && ["APPROVED", "PARTIALLY_PAID"].includes(bill.status));
  const isSelfMaker = bill?.created_by === detail.context?.user.id;
  const canVerify = hasWorkspacePermission(detail.context, "purchasing.verify_3way");
  const canEscalateVerify = canOperationalMutate(
    detail.context,
    "purchasing.verify_3way",
    "approvals.approve_level1",
  );
  const canPay = hasWorkspacePermission(
    detail.context,
    "purchasing.pay_bill",
    "finance.pay_disbursement",
  );
  const canRequestSettlement = canOperationalMutate(
    detail.context,
    "purchasing.pay_bill",
    "finance.pay_disbursement",
    "approvals.approve_level1",
  );

  const amounts = useMemo(() => {
    if (!bill) {
      return { subtotal: 0, taxAmount: 0, outstanding: 0 };
    }
    const subtotal =
      bill.lines.length > 0
        ? bill.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0)
        : bill.three_way_match.bill_subtotal;
    const { taxAmount } = computeDocumentCardAmounts(bill.total_amount, subtotal);
    const outstanding =
      bill.status === "CANCELLED"
        ? 0
        : Math.max(0, bill.total_amount - bill.paid_amount);
    return { subtotal, taxAmount, outstanding };
  }, [bill]);

  function togglePaySection() {
    if (!bill) return;
    setIsPayOpen((prev) => {
      const next = !prev;
      if (next) {
        setPayAmount(String(bill.remaining_balance));
        setCashBankAccountId((current) => current || accounts[0]?.id || "");
      }
      return next;
    });
  }

  function closePaySection() {
    setIsPayOpen(false);
  }

  async function handleVerify() {
    await detail.runMutation(() => verifyBillThreeWay(billId), {
      errorFallback: "3-Way Match verification failed.",
      onSuccess: async (res) => {
        detail.feedback.setNotice(
          `3-Way Match verified (${res.data?.sod_path}) & AP accrual posted to GL.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleEscalateVerify() {
    await detail.runMutation(() => escalateVerifyBill(billId), {
      errorFallback: "Failed to escalate bill verification.",
      successNotice: "Supplier Bill escalated to Tenant Admin Approval Inbox (Path 4).",
      onSuccess: detail.reload,
    });
  }

  async function handlePay(payload: {
    amount?: number;
    cash_bank_account_id: string;
    transfer_reference: string;
    payment_proof?: File | null;
  }) {
    return detail.runMutation(() => payApBill(billId, payload), {
      errorFallback: "Failed to pay AP bill.",
      successNotice: "AP payment recorded & Cash/Bank journal posted (2101 -> Cash/Bank).",
      onSuccess: detail.reload,
    });
  }

  async function confirmPay() {
    if (!cashBankAccountId || !transferRef.trim()) return;
    const ok = await handlePay({
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
      payment_proof: paymentProofFile,
    });
    if (ok) {
      setIsPayOpen(false);
      setTransferRef("");
      setPaymentProofFile(null);
    }
  }

  async function handleRequestEmergencySettlement() {
    if (!bill) return;
    await detail.runMutation(
      () => requestApEmergencySettlement(bill.id, { amount: bill.remaining_balance }),
      {
        errorFallback: "Failed to escalate AP emergency settlement.",
        successNotice:
          "Submitted to Tenant Admin Approval Inbox for Executive Emergency Settlement.",
        onSuccess: detail.reload,
      },
    );
  }

  return {
    ...detail,
    accounts,
    isPendingVerification,
    isPayable,
    isSelfMaker,
    canVerify,
    canEscalateVerify,
    canPay,
    canRequestSettlement,
    ...amounts,
    isPayOpen,
    cashBankAccountId,
    setCashBankAccountId,
    payAmount,
    setPayAmount,
    transferRef,
    setTransferRef,
    paymentProofFile,
    setPaymentProofFile,
    togglePaySection,
    closePaySection,
    confirmPay,
    handleVerify,
    handleEscalateVerify,
    handlePay,
    handleRequestEmergencySettlement,
  };
}
