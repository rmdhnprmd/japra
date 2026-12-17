"use client";

import type {
  CashBankAccountDto,
  CustomerCreditSourceDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchCashBankOverview } from "@/lib/workspace/workspaceClient";

export interface CustomerRefundPayload {
  customerId: string;
  branchId: string;
  cashBankAccountId: string;
  amount: number;
  refundDate?: string;
  transferReference?: string;
  reason: string;
  notes?: string;
  paymentProof?: File | null;
}

interface UseCustomerRefundFormParams {
  open: boolean;
  customerId: string;
  branchScopeId?: string;
  availableCredit: number;
  sources: CustomerCreditSourceDto[];
  onClose: () => void;
  onSubmit: (payload: CustomerRefundPayload) => Promise<boolean>;
}

/**
 * Form state, branch credit resolution, account loading, and validation for CustomerRefundModal.
 */
export function useCustomerRefundForm({
  open,
  customerId,
  branchScopeId,
  availableCredit,
  sources,
  onClose,
  onSubmit,
}: UseCustomerRefundFormParams) {
  const branchOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; credit: number }>();
    for (const s of sources) {
      const existing = map.get(s.branch_id);
      if (existing) {
        existing.credit += s.remaining_amount;
      } else {
        map.set(s.branch_id, {
          id: s.branch_id,
          name: s.branch_name ?? "Branch",
          credit: s.remaining_amount,
        });
      }
    }
    return Array.from(map.values());
  }, [sources]);

  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [refundDate, setRefundDate] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  const activeBranchId =
    branchScopeId || selectedBranchId || branchOptions[0]?.id || "";

  const branchAvailableCredit = useMemo(() => {
    const matched = branchOptions.find((b) => b.id === activeBranchId);
    if (!matched) return availableCredit;
    return Math.min(availableCredit, Math.round(matched.credit * 10000) / 10000);
  }, [branchOptions, activeBranchId, availableCredit]);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      const initBranch = branchScopeId || branchOptions[0]?.id || "";
      setSelectedBranchId(initBranch);
      const branchMatch = branchOptions.find((b) => b.id === initBranch);
      const defaultAmt = branchMatch
        ? Math.min(availableCredit, Math.round(branchMatch.credit * 10000) / 10000)
        : availableCredit;
      setAmount(defaultAmt > 0 ? String(defaultAmt) : "");
      setRefundDate(new Date().toISOString().slice(0, 10));
      setTransferRef("");
      setReason("");
      setNotes("");
      setPaymentProofFile(null);
    }
  }

  const loadAccounts = useCallback(async (branchId: string) => {
    if (!branchId) {
      setAccounts([]);
      return;
    }
    setLoadingAccounts(true);
    const res = await fetchCashBankOverview(branchId);
    setLoadingAccounts(false);
    if (res.ok && res.data) {
      const active = res.data.accounts.filter((a) => a.is_active !== false);
      setAccounts(active);
      setCashBankAccountId((prev) =>
        active.some((a) => a.id === prev) ? prev : (active[0]?.id ?? ""),
      );
    } else {
      setAccounts([]);
    }
  }, []);

  useEffect(() => {
    if (open && activeBranchId) {
      const timer = setTimeout(() => {
        void loadAccounts(activeBranchId);
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open, activeBranchId, loadAccounts]);

  const selectedAccount = accounts.find((a) => a.id === cashBankAccountId) ?? null;
  const parsedAmount = Number(amount);
  const exceedsCredit =
    Number.isFinite(parsedAmount) && parsedAmount > branchAvailableCredit + 0.0001;
  const exceedsAccountBalance =
    selectedAccount !== null &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > selectedAccount.balance + 0.0001;

  const isValid =
    Boolean(activeBranchId) &&
    Boolean(cashBankAccountId) &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    !exceedsCredit &&
    !exceedsAccountBalance &&
    reason.trim().length >= 3;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid) return;
    const ok = await onSubmit({
      customerId,
      branchId: activeBranchId,
      cashBankAccountId,
      amount: parsedAmount,
      refundDate: refundDate || undefined,
      transferReference: transferRef.trim() || undefined,
      reason: reason.trim(),
      notes: notes.trim() || undefined,
      paymentProof: paymentProofFile,
    });
    if (ok) {
      onClose();
    }
  }

  return {
    branchOptions,
    activeBranchId,
    setSelectedBranchId,
    branchAvailableCredit,
    accounts,
    loadingAccounts,
    selectedAccount,
    cashBankAccountId,
    setCashBankAccountId,
    amount,
    setAmount,
    parsedAmount,
    refundDate,
    setRefundDate,
    transferRef,
    setTransferRef,
    reason,
    setReason,
    notes,
    setNotes,
    paymentProofFile,
    setPaymentProofFile,
    exceedsAccountBalance,
    isValid,
    handleSubmit,
  };
}
