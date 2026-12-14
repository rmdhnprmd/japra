"use client";

import type {
  CashBankAccountDto,
  CustomerDto,
  CustomerReceiptContextOpenInvoiceDto,
  CustomerReceiptContextOrderDto,
} from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { resolveScopeMeta } from "@/lib/workspace/nav/scopeMeta";
import {
  createCustomerReceipt,
  fetchCashBankOverview,
  fetchCustomerReceiptContext,
  fetchCustomers,
} from "@/lib/workspace/workspaceClient";
import {
  computeFifoAllocations,
  computeParsedAllocations,
  parsePositiveAmount,
  resolveReceiptType,
  roundCurrency4,
  todayInTimezone,
  type ReceiptCreateMode,
} from "./receiptFormUtils";

const TOTAL_REQUIRED_STEPS = 4;

export function useCreateCustomerReceiptForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const branchScope = useModuleBranchScope();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const initialCustomerId = searchParams.get("customer_id") ?? "";
  const initialSoId = searchParams.get("so_id") ?? "";
  const initialMode: ReceiptCreateMode =
    searchParams.get("mode") === "deposit" ? "deposit" : "settlement";

  const { effectiveBranchId } = branchScope;
  const workspaceTimezone = branchScope.context
    ? resolveScopeMeta(
        branchScope.context,
        effectiveBranchId || branchScope.selectedScope,
      ).timezone
    : "Asia/Jakarta";

  const [mode, setMode] = useState<ReceiptCreateMode>(initialMode);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [loadingMaster, setLoadingMaster] = useState(true);

  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [paymentDate, setPaymentDate] = useState(() =>
    todayInTimezone(workspaceTimezone),
  );
  const [transferReference, setTransferReference] = useState("");
  const [receivedAmountInput, setReceivedAmountInput] = useState("");
  const [salesOrderId, setSalesOrderId] = useState(initialSoId);
  const [notes, setNotes] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [confirmOverpayment, setConfirmOverpayment] = useState(false);

  const [loadingContext, setLoadingContext] = useState(false);
  const [openInvoices, setOpenInvoices] = useState<
    CustomerReceiptContextOpenInvoiceDto[]
  >([]);
  const [activeOrders, setActiveOrders] = useState<
    CustomerReceiptContextOrderDto[]
  >([]);
  const [allocationsMap, setAllocationsMap] = useState<Record<string, string>>(
    {},
  );

  useEffect(() => {
    let active = true;
    async function loadMaster() {
      setLoadingMaster(true);
      const [custRes, cbRes] = await Promise.all([
        fetchCustomers({ status: "active" }),
        effectiveBranchId
          ? fetchCashBankOverview(effectiveBranchId)
          : Promise.resolve(null),
      ]);
      if (!active) return;

      if (custRes.ok && custRes.data) {
        setCustomers(custRes.data.data);
      } else {
        handleApiError(custRes.data, "Failed to load customers.");
      }

      if (cbRes && cbRes.ok && cbRes.data) {
        const activeAccounts = cbRes.data.accounts.filter(
          (a) => a.is_active !== false,
        );
        setAccounts(activeAccounts);
        setCashBankAccountId((prev) =>
          activeAccounts.some((a) => a.id === prev)
            ? prev
            : (activeAccounts[0]?.id ?? ""),
        );
      } else {
        setAccounts([]);
        setCashBankAccountId("");
      }

      setLoadingMaster(false);
    }

    void loadMaster();
    return () => {
      active = false;
    };
  }, [effectiveBranchId, handleApiError]);

  useEffect(() => {
    let active = true;
    async function loadCustomerContext() {
      if (!customerId || !effectiveBranchId) {
        setOpenInvoices([]);
        setActiveOrders([]);
        setAllocationsMap({});
        return;
      }

      setLoadingContext(true);
      const res = await fetchCustomerReceiptContext(
        customerId,
        effectiveBranchId,
      );
      if (!active) return;

      if (res.ok && res.data) {
        setOpenInvoices(res.data.data.open_invoices);
        setActiveOrders(res.data.data.active_sales_orders);
        setAllocationsMap({});
        setSalesOrderId((prev) =>
          res.data?.data.active_sales_orders.some((so) => so.id === prev)
            ? prev
            : "",
        );
      } else {
        setOpenInvoices([]);
        setActiveOrders([]);
        handleApiError(
          res.data,
          "Failed to load customer open invoices and sales orders.",
        );
      }
      setLoadingContext(false);
    }

    void loadCustomerContext();
    return () => {
      active = false;
    };
  }, [customerId, effectiveBranchId, handleApiError]);

  const receivedAmount = useMemo(
    () => parsePositiveAmount(receivedAmountInput),
    [receivedAmountInput],
  );

  const parsedAllocations = useMemo(
    () => computeParsedAllocations(mode, openInvoices, allocationsMap),
    [mode, openInvoices, allocationsMap],
  );

  const allocatedTotal = useMemo(
    () =>
      roundCurrency4(
        parsedAllocations.reduce((sum, row) => sum + row.amount, 0),
      ),
    [parsedAllocations],
  );

  const unallocatedAmount = useMemo(
    () => Math.max(0, roundCurrency4(receivedAmount - allocatedTotal)),
    [receivedAmount, allocatedTotal],
  );

  const totalOpenAr = useMemo(
    () =>
      roundCurrency4(
        openInvoices.reduce((sum, inv) => sum + inv.remaining_balance, 0),
      ),
    [openInvoices],
  );

  const allocationExceedsReceipt =
    mode === "settlement" && allocatedTotal > receivedAmount + 0.0001;

  const hasInvoiceExceedingBalance = useMemo(() => {
    if (mode !== "settlement") return false;
    return openInvoices.some((inv) => {
      const val = Number(allocationsMap[inv.id] ?? "");
      return Number.isFinite(val) && val > inv.remaining_balance + 0.0001;
    });
  }, [mode, openInvoices, allocationsMap]);

  const needsOverpaymentConfirmation =
    mode === "settlement" &&
    parsedAllocations.length > 0 &&
    unallocatedAmount > 0.0001;

  const settlementWithoutAllocations =
    mode === "settlement" && parsedAllocations.length === 0;

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId],
  );

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === cashBankAccountId) ?? null,
    [accounts, cashBankAccountId],
  );

  const selectedOrder = useMemo(
    () => activeOrders.find((so) => so.id === salesOrderId) ?? null,
    [activeOrders, salesOrderId],
  );

  const handleModeChange = useCallback((next: ReceiptCreateMode) => {
    setMode(next);
    setConfirmOverpayment(false);
  }, []);

  const handleReceivedAmountChange = useCallback((raw: string) => {
    setReceivedAmountInput(raw);
    setConfirmOverpayment(false);
  }, []);

  const toggleInvoiceAllocation = useCallback(
    (inv: CustomerReceiptContextOpenInvoiceDto, checked: boolean) => {
      setAllocationsMap((prev) => {
        const next = { ...prev };
        if (!checked) {
          delete next[inv.id];
          return next;
        }
        const remainingBudget = Math.max(0, receivedAmount - allocatedTotal);
        const suggested =
          receivedAmount > 0
            ? Math.min(
                inv.remaining_balance,
                remainingBudget > 0 ? remainingBudget : inv.remaining_balance,
              )
            : inv.remaining_balance;
        next[inv.id] = String(Math.round(suggested * 100) / 100);
        return next;
      });
    },
    [receivedAmount, allocatedTotal],
  );

  const setInvoiceAllocation = useCallback((invoiceId: string, raw: string) => {
    setAllocationsMap((prev) => ({
      ...prev,
      [invoiceId]: raw,
    }));
  }, []);

  const fillInvoiceFull = useCallback(
    (inv: CustomerReceiptContextOpenInvoiceDto) => {
      setAllocationsMap((prev) => ({
        ...prev,
        [inv.id]: String(inv.remaining_balance),
      }));
    },
    [],
  );

  const clearAllocations = useCallback(() => {
    setAllocationsMap({});
  }, []);

  const autoAllocateFifo = useCallback(() => {
    setAllocationsMap(computeFifoAllocations(receivedAmount, openInvoices));
  }, [receivedAmount, openInvoices]);

  const fillTotalFromAllocations = useCallback(() => {
    if (allocatedTotal > 0) {
      setReceivedAmountInput(String(allocatedTotal));
      setConfirmOverpayment(false);
    }
  }, [allocatedTotal]);

  const completedRequired = [
    Boolean(effectiveBranchId && customerId),
    Boolean(cashBankAccountId),
    Boolean(transferReference.trim()),
    receivedAmount > 0,
  ].filter(Boolean).length;

  const canSubmit = Boolean(
    effectiveBranchId &&
      customerId &&
      cashBankAccountId &&
      transferReference.trim() &&
      receivedAmount > 0 &&
      !allocationExceedsReceipt &&
      !hasInvoiceExceedingBalance &&
      (!settlementWithoutAllocations || confirmOverpayment) &&
      (!needsOverpaymentConfirmation || confirmOverpayment),
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (
      !effectiveBranchId ||
      !customerId ||
      !cashBankAccountId ||
      receivedAmount <= 0
    ) {
      feedback.setErrorMessage(
        "Complete branch, customer, Cash/Bank account, and receipt amount.",
      );
      return;
    }

    if (hasInvoiceExceedingBalance) {
      feedback.setErrorMessage(
        "One or more invoice allocations exceed that invoice's remaining open AR balance.",
      );
      return;
    }

    if (allocationExceedsReceipt) {
      feedback.setErrorMessage(
        "Total invoice allocations cannot exceed received transfer amount.",
      );
      return;
    }

    const receiptType = resolveReceiptType(mode, parsedAllocations.length);
    const allowOverpayment =
      mode === "deposit" || (unallocatedAmount > 0.0001 && confirmOverpayment);

    await runMutation(
      () =>
        createCustomerReceipt({
          branch_id: effectiveBranchId,
          customer_id: customerId,
          cash_bank_account_id: cashBankAccountId,
          payment_date: paymentDate || undefined,
          transfer_reference: transferReference.trim(),
          received_amount: receivedAmount,
          receipt_type: receiptType,
          sales_order_id:
            mode === "deposit" && salesOrderId ? salesOrderId : undefined,
          allow_overpayment: allowOverpayment,
          notes: notes.trim() || undefined,
          payment_proof: paymentProofFile,
          allocations:
            mode === "settlement"
              ? parsedAllocations.map((row) => ({
                  sales_invoice_id: row.sales_invoice_id,
                  amount: row.amount,
                }))
              : [],
        }),
      {
        errorFallback: "Failed to record customer receipt.",
        onSuccess: (res) => {
          if (res.data?.data?.id) {
            router.push(`/sales/receipts/${res.data.data.id}`);
          } else {
            router.push("/sales/receipts");
          }
        },
      },
    );
  }

  return {
    branchScope,
    feedback,
    submitting,
    loadingMaster,
    loadingContext,
    mode,
    customers,
    accounts,
    customerId,
    setCustomerId,
    cashBankAccountId,
    setCashBankAccountId,
    paymentDate,
    setPaymentDate,
    transferReference,
    setTransferReference,
    receivedAmountInput,
    handleReceivedAmountChange,
    salesOrderId,
    setSalesOrderId,
    notes,
    setNotes,
    paymentProofFile,
    setPaymentProofFile,
    confirmOverpayment,
    setConfirmOverpayment,
    openInvoices,
    activeOrders,
    allocationsMap,
    receivedAmount,
    parsedAllocations,
    allocatedTotal,
    unallocatedAmount,
    totalOpenAr,
    allocationExceedsReceipt,
    hasInvoiceExceedingBalance,
    needsOverpaymentConfirmation,
    settlementWithoutAllocations,
    selectedCustomer,
    selectedAccount,
    selectedOrder,
    completedRequired,
    totalRequired: TOTAL_REQUIRED_STEPS,
    canSubmit,
    handleModeChange,
    toggleInvoiceAllocation,
    setInvoiceAllocation,
    fillInvoiceFull,
    clearAllocations,
    autoAllocateFifo,
    fillTotalFromAllocations,
    handleSubmit,
  };
}
