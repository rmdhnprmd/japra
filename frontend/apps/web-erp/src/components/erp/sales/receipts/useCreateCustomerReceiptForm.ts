"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { resolveScopeMeta } from "@/lib/workspace/nav/scopeMeta";
import { createCustomerReceipt } from "@/lib/workspace/workspaceClient";
import {
  buildCreateCustomerReceiptPayload,
  parsePositiveAmount,
  todayInTimezone,
  validateCustomerReceiptForm,
  type ReceiptCreateMode,
} from "./receiptFormUtils";
import { useCustomerReceiptData } from "./useCustomerReceiptData";
import { useReceiptAllocations } from "./useReceiptAllocations";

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
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [paymentDate, setPaymentDate] = useState(() =>
    todayInTimezone(workspaceTimezone),
  );
  const [transferReference, setTransferReference] = useState("");
  const [receivedAmountInput, setReceivedAmountInput] = useState("");
  const [pphWithheldInput, setPphWithheldInput] = useState("");
  const [pphTaxCategory, setPphTaxCategory] = useState<"PPH_23" | "PPH_4_2">("PPH_23");
  const [pphTaxRate, setPphTaxRate] = useState("2");
  const [pphCertificateNumber, setPphCertificateNumber] = useState("");
  const [pphCertificateDate, setPphCertificateDate] = useState("");
  const [currencyCode, setCurrencyCode] = useState("IDR");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [notes, setNotes] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [confirmOverpayment, setConfirmOverpayment] = useState(false);
  const [allocationsMap, setAllocationsMap] = useState<Record<string, string>>(
    {},
  );

  const clearAllocations = useCallback(() => setAllocationsMap({}), []);

  const receivedAmount = useMemo(
    () => parsePositiveAmount(receivedAmountInput),
    [receivedAmountInput],
  );
  const pphWithheldAmount = useMemo(
    () => parsePositiveAmount(pphWithheldInput),
    [pphWithheldInput],
  );

  const data = useCustomerReceiptData({
    effectiveBranchId,
    customerId,
    initialSoId,
    handleApiError,
    onResetAllocations: clearAllocations,
  });

  const allocations = useReceiptAllocations({
    mode,
    receivedAmount,
    pphWithheldAmount,
    openInvoices: data.openInvoices,
    allocationsMap,
    setAllocationsMap,
  });

  const selectedCustomer = useMemo(
    () => data.customers.find((c) => c.id === customerId) ?? null,
    [data.customers, customerId],
  );

  const selectedAccount = useMemo(
    () => data.accounts.find((a) => a.id === data.cashBankAccountId) ?? null,
    [data.accounts, data.cashBankAccountId],
  );

  const selectedOrder = useMemo(
    () => data.activeOrders.find((so) => so.id === data.salesOrderId) ?? null,
    [data.activeOrders, data.salesOrderId],
  );

  const handleModeChange = useCallback((next: ReceiptCreateMode) => {
    setMode(next);
    setConfirmOverpayment(false);
  }, []);

  const handleReceivedAmountChange = useCallback((raw: string) => {
    setReceivedAmountInput(raw);
    setConfirmOverpayment(false);
  }, []);

  const fillTotalFromAllocations = useCallback(() => {
    if (allocations.summary.allocatedTotal > 0) {
      setReceivedAmountInput(String(allocations.summary.allocatedTotal));
      setConfirmOverpayment(false);
    }
  }, [allocations.summary.allocatedTotal]);

  const completedRequired = [
    Boolean(effectiveBranchId && customerId),
    Boolean(data.cashBankAccountId),
    Boolean(transferReference.trim()),
    receivedAmount > 0,
  ].filter(Boolean).length;

  const canSubmit = Boolean(
    effectiveBranchId &&
      customerId &&
      data.cashBankAccountId &&
      transferReference.trim() &&
      receivedAmount > 0 &&
      !allocations.summary.allocationExceedsReceipt &&
      !allocations.summary.hasInvoiceExceedingBalance &&
      (!allocations.summary.settlementWithoutAllocations || confirmOverpayment) &&
      (!allocations.summary.needsOverpaymentConfirmation || confirmOverpayment),
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validationError = validateCustomerReceiptForm({
      effectiveBranchId,
      customerId,
      cashBankAccountId: data.cashBankAccountId,
      receivedAmount,
      pphWithheldAmount,
      pphTaxCategory,
      pphCertificateNumber,
      hasInvoiceExceedingBalance: allocations.summary.hasInvoiceExceedingBalance,
      allocationExceedsReceipt: allocations.summary.allocationExceedsReceipt,
    });
    if (validationError) {
      feedback.setErrorMessage(validationError);
      return;
    }

    const payload = buildCreateCustomerReceiptPayload({
      effectiveBranchId,
      customerId,
      cashBankAccountId: data.cashBankAccountId,
      paymentDate,
      transferReference,
      receivedAmount,
      pphWithheldAmount,
      pphTaxCategory,
      pphTaxRate: Number(pphTaxRate) || 0,
      pphCertificateNumber,
      pphCertificateDate: pphCertificateDate || paymentDate,
      currencyCode,
      exchangeRate: currencyCode === "IDR" ? 1 : Number(exchangeRate) || 1,
      mode,
      salesOrderId: data.salesOrderId,
      unallocatedAmount: allocations.summary.unallocatedAmount,
      confirmOverpayment,
      notes,
      paymentProofFile,
      parsedAllocations: allocations.summary.parsedAllocations,
    });

    await runMutation(() => createCustomerReceipt(payload), {
      errorFallback: "Failed to record customer receipt.",
      onSuccess: (res) => {
        if (res.data?.data?.id) {
          router.push(`/sales/receipts/${res.data.data.id}`);
        } else {
          router.push("/sales/receipts");
        }
      },
    });
  }

  return {
    branchScope,
    feedback,
    submitting,
    loadingMaster: data.loadingMaster,
    loadingContext: data.loadingContext,
    mode,
    customers: data.customers,
    accounts: data.accounts,
    customerId,
    setCustomerId,
    cashBankAccountId: data.cashBankAccountId,
    setCashBankAccountId: data.setCashBankAccountId,
    paymentDate,
    setPaymentDate,
    transferReference,
    setTransferReference,
    receivedAmountInput,
    handleReceivedAmountChange,
    pphWithheldInput,
    setPphWithheldInput,
    pphTaxCategory,
    setPphTaxCategory,
    pphTaxRate,
    setPphTaxRate,
    pphCertificateNumber,
    setPphCertificateNumber,
    pphCertificateDate,
    setPphCertificateDate,
    pphWithheldAmount,
    currencyCode,
    setCurrencyCode,
    exchangeRate,
    setExchangeRate,
    salesOrderId: data.salesOrderId,
    setSalesOrderId: data.setSalesOrderId,
    notes,
    setNotes,
    paymentProofFile,
    setPaymentProofFile,
    confirmOverpayment,
    setConfirmOverpayment,
    openInvoices: data.openInvoices,
    activeOrders: data.activeOrders,
    allocationsMap,
    receivedAmount,
    ...allocations.summary,
    selectedCustomer,
    selectedAccount,
    selectedOrder,
    completedRequired,
    totalRequired: TOTAL_REQUIRED_STEPS,
    canSubmit,
    handleModeChange,
    toggleInvoiceAllocation: allocations.toggleInvoiceAllocation,
    setInvoiceAllocation: allocations.setInvoiceAllocation,
    fillInvoiceFull: allocations.fillInvoiceFull,
    clearAllocations,
    autoAllocateFifo: allocations.autoAllocateFifo,
    fillTotalFromAllocations,
    handleSubmit,
  };
}
