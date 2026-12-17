"use client";

import type {
  ApPaymentContextOpenBillDto,
  ApPaymentContextOrderDto,
  CashBankAccountDto,
  SupplierDto,
} from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { resolveScopeMeta } from "@/lib/workspace/nav/scopeMeta";
import {
  createApPayment,
  fetchApPaymentSupplierContext,
  fetchCashBankOverview,
  fetchSuppliers,
} from "@/lib/workspace/workspaceClient";
import {
  computeEffectiveWithheldAmount,
  createInitialWithholdingState,
  type PurchasingWithholdingFormState,
} from "@/components/erp/purchasing/shared/PurchasingWithholdingSection";
import {
  computeFifoBillAllocations,
  deriveApPaymentTotals,
  resolveApPaymentType,
  todayInTimezone,
  type ApPaymentCreateMode,
} from "./apPaymentUtils";

export function useCreateApPaymentForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const branchScope = useModuleBranchScope();
  const feedback = useErpFeedback();
  const { handleApiError, clearFeedback, setErrorMessage } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const initialSupplierId = searchParams.get("supplier_id") ?? "";
  const initialPoId =
    searchParams.get("po_id") ?? searchParams.get("purchase_order_id") ?? "";
  const modeParam = (searchParams.get("mode") ?? searchParams.get("type") ?? "").toLowerCase();
  const initialMode: ApPaymentCreateMode =
    modeParam === "deposit" || modeParam === "supplier_deposit"
      ? "deposit"
      : "settlement";

  const { effectiveBranchId } = branchScope;
  const tz = branchScope.context
    ? resolveScopeMeta(branchScope.context, effectiveBranchId || branchScope.selectedScope).timezone
    : "Asia/Jakarta";

  const [mode, setMode] = useState<ApPaymentCreateMode>(initialMode);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [supplierId, setSupplierId] = useState(initialSupplierId);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => todayInTimezone(tz));
  const [transferReference, setTransferReference] = useState("");
  const [paidAmountInput, setPaidAmountInput] = useState("");
  const [currencyCode, setCurrencyCode] = useState("IDR");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [purchaseOrderId, setPurchaseOrderId] = useState(initialPoId);
  const [notes, setNotes] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [confirmOverpayment, setConfirmOverpayment] = useState(false);

  const [loadingContext, setLoadingContext] = useState(false);
  const [availableCreditBalance, setAvailableCreditBalance] = useState(0);
  const [openBills, setOpenBills] = useState<ApPaymentContextOpenBillDto[]>([]);
  const [activeOrders, setActiveOrders] = useState<ApPaymentContextOrderDto[]>([]);
  const [allocationsMap, setAllocationsMap] = useState<Record<string, string>>({});
  const [pph, setPph] = useState<PurchasingWithholdingFormState>(createInitialWithholdingState);

  useEffect(() => {
    let active = true;
    async function loadMaster() {
      setLoadingMaster(true);
      const [supRes, cbRes] = await Promise.all([
        fetchSuppliers({ status: "active" }),
        effectiveBranchId ? fetchCashBankOverview(effectiveBranchId) : Promise.resolve(null),
      ]);
      if (!active) return;
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      else handleApiError(supRes.data, "Failed to load suppliers.");

      if (cbRes?.ok && cbRes.data) {
        const list = cbRes.data.accounts.filter((a) => a.is_active !== false);
        setAccounts(list);
        setCashBankAccountId((prev) => (list.some((a) => a.id === prev) ? prev : (list[0]?.id ?? "")));
      } else {
        setAccounts([]);
        setCashBankAccountId("");
      }
      setLoadingMaster(false);
    }
    void loadMaster();
    return () => { active = false; };
  }, [effectiveBranchId, handleApiError]);

  useEffect(() => {
    let active = true;
    async function loadContext() {
      if (!supplierId || !effectiveBranchId) {
        setOpenBills([]); setActiveOrders([]); setAvailableCreditBalance(0); setAllocationsMap({});
        return;
      }
      setLoadingContext(true);
      const res = await fetchApPaymentSupplierContext(supplierId, effectiveBranchId);
      if (!active) return;
      if (res.ok && res.data) {
        const ctx = res.data.data;
        setAvailableCreditBalance(ctx.available_credit_balance ?? 0);
        setOpenBills(ctx.open_bills);
        setActiveOrders(ctx.active_purchase_orders);
        setAllocationsMap({});
        setPurchaseOrderId((prev) =>
          ctx.active_purchase_orders.some((po) => po.id === prev) ? prev : "",
        );
      } else {
        setOpenBills([]); setActiveOrders([]); setAvailableCreditBalance(0);
        handleApiError(res.data, "Failed to load supplier open AP bills and POs.");
      }
      setLoadingContext(false);
    }
    void loadContext();
    return () => { active = false; };
  }, [supplierId, effectiveBranchId, handleApiError]);

  const defaultPphDpp = useMemo(() => {
    let sum = 0;
    for (const bill of openBills) {
      const alloc = Number(allocationsMap[bill.id] ?? "");
      if (Number.isFinite(alloc) && alloc > 0 && bill.total_amount > 0) {
        const sub = bill.subtotal_amount ?? bill.total_amount;
        sum += alloc * (sub / bill.total_amount);
      }
    }
    return Math.round((sum > 0 ? sum : parseFloat(paidAmountInput) || 0) * 100) / 100;
  }, [openBills, allocationsMap, paidAmountInput]);

  const pphWithheldAmount = useMemo(
    () => (mode === "settlement" ? computeEffectiveWithheldAmount(pph, defaultPphDpp) : 0),
    [mode, pph, defaultPphDpp],
  );

  const totals = useMemo(
    () =>
      deriveApPaymentTotals({
        mode,
        paidAmountInput,
        openBills,
        allocationsMap,
        pphWithheldAmount,
      }),
    [mode, paidAmountInput, openBills, allocationsMap, pphWithheldAmount],
  );
  const selectedSupplier = useMemo(() => suppliers.find((s) => s.id === supplierId) ?? null, [suppliers, supplierId]);
  const selectedAccount = useMemo(() => accounts.find((a) => a.id === cashBankAccountId) ?? null, [accounts, cashBankAccountId]);
  const selectedOrder = useMemo(() => activeOrders.find((po) => po.id === purchaseOrderId) ?? null, [activeOrders, purchaseOrderId]);

  const handleModeChange = useCallback((next: ApPaymentCreateMode) => { setMode(next); setConfirmOverpayment(false); }, []);
  const handlePaidAmountChange = useCallback((raw: string) => { setPaidAmountInput(raw); setConfirmOverpayment(false); }, []);
  const toggleBillAllocation = useCallback((bill: ApPaymentContextOpenBillDto, checked: boolean) => {
    setAllocationsMap((prev) => {
      const next = { ...prev };
      if (!checked) { delete next[bill.id]; return next; }
      const budget = Math.max(0, totals.paidAmount - totals.allocatedTotal);
      const val = totals.paidAmount > 0 ? Math.min(bill.remaining_balance, budget > 0 ? budget : bill.remaining_balance) : bill.remaining_balance;
      next[bill.id] = String(Math.round(val * 100) / 100);
      return next;
    });
  }, [totals.paidAmount, totals.allocatedTotal]);

  const setBillAllocation = useCallback((id: string, raw: string) => setAllocationsMap((prev) => ({ ...prev, [id]: raw })), []);
  const fillBillFull = useCallback((b: ApPaymentContextOpenBillDto) => setAllocationsMap((prev) => ({ ...prev, [b.id]: String(b.remaining_balance) })), []);
  const clearAllocations = useCallback(() => setAllocationsMap({}), []);
  const autoAllocateFifo = useCallback(() => setAllocationsMap(computeFifoBillAllocations(totals.paidAmount, openBills)), [totals.paidAmount, openBills]);
  const fillTotalFromAllocations = useCallback(() => {
    if (totals.allocatedTotal > 0) { setPaidAmountInput(String(totals.allocatedTotal)); setConfirmOverpayment(false); }
  }, [totals.allocatedTotal]);

  const bankBalanceExceeded = Boolean(selectedAccount && totals.paidAmount > selectedAccount.balance + 0.0001);
  const completedRequired = [Boolean(effectiveBranchId && supplierId), Boolean(cashBankAccountId), Boolean(transferReference.trim()), totals.paidAmount > 0].filter(Boolean).length;
  const canSubmit = Boolean(
    effectiveBranchId && supplierId && cashBankAccountId && transferReference.trim() && totals.paidAmount > 0 &&
      !totals.allocationExceedsPayment && !totals.hasBillExceedingBalance && !bankBalanceExceeded &&
      (!totals.settlementWithoutAllocations || confirmOverpayment) &&
      (!totals.needsOverpaymentConfirmation || confirmOverpayment),
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    clearFeedback();
    if (!effectiveBranchId || !supplierId || !cashBankAccountId || !transferReference.trim() || totals.paidAmount <= 0) {
      setErrorMessage("Complete branch, supplier, Cash/Bank account, reference, and amount.");
      return;
    }
    const paymentType = resolveApPaymentType(mode, totals.parsedAllocations.length);
    const allowOverpayment = mode === "deposit" || (totals.unallocatedAmount > 0.0001 && confirmOverpayment);
    await runMutation(
      () => createApPayment({
        branch_id: effectiveBranchId, supplier_id: supplierId, cash_bank_account_id: cashBankAccountId,
        payment_type: paymentType, payment_date: paymentDate, paid_amount: totals.paidAmount,
        currency_code: currencyCode,
        exchange_rate: currencyCode === "IDR" ? 1 : Number(exchangeRate) || 1,
        purchase_order_id: mode === "deposit" && purchaseOrderId ? purchaseOrderId : undefined,
        transfer_reference: transferReference.trim(), notes: notes.trim() || undefined,
        allow_overpayment: allowOverpayment, payment_proof: paymentProofFile,
        ...(mode === "settlement" && pph.enabled
          ? {
              pph_tax_mapping_id: pph.mappingId || undefined,
              pph_tax_category: pph.category,
              pph_tax_object_code: pph.objectCode.trim() || undefined,
              pph_tax_rate: pph.taxRate.trim() !== "" ? Number(pph.taxRate) : undefined,
              pph_dpp_amount: pph.dppAmount.trim() !== "" ? Number(pph.dppAmount) : defaultPphDpp,
              pph_withheld_amount: pphWithheldAmount,
              pph_certificate_number: pph.certificateNumber.trim() || undefined,
              pph_certificate_date: pph.certificateDate.trim() || undefined,
            }
          : {}),
        allocations: mode === "settlement" ? totals.parsedAllocations.map((r) => ({ supplier_bill_id: r.supplier_bill_id, amount: r.amount })) : [],
      }),
      {
        errorFallback: "Failed to post AP Payment.",
        onSuccess: (res) => router.push(res.data?.data?.id ? `/purchasing/payments/${res.data.data.id}` : "/purchasing/payments"),
      },
    );
  }

  return {
    branchScope, feedback, submitting, loadingMaster, loadingContext, mode, suppliers, accounts,
    supplierId, setSupplierId, cashBankAccountId, setCashBankAccountId, paymentDate, setPaymentDate,
    transferReference, setTransferReference, paidAmountInput, handlePaidAmountChange,
    currencyCode, setCurrencyCode, exchangeRate, setExchangeRate, purchaseOrderId,
    setPurchaseOrderId, notes, setNotes, paymentProofFile, setPaymentProofFile, confirmOverpayment,
    setConfirmOverpayment, availableCreditBalance, openBills, activeOrders, allocationsMap, ...totals,
    bankBalanceExceeded, selectedSupplier, selectedAccount, selectedOrder, completedRequired,
    totalRequired: 4, canSubmit, handleModeChange, toggleBillAllocation, setBillAllocation, fillBillFull,
    clearAllocations, autoAllocateFifo, fillTotalFromAllocations, handleSubmit,
    pph, setPph, defaultPphDpp, pphWithheldAmount,
  };
}
