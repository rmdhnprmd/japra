"use client";

import type { SalesInvoiceMode, SalesOrderDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import {
  calculateDraftSalesInvoiceTotals,
  calculateSalesOrderPreviewTotals,
  createEmptyDraftSalesInvoiceLine,
  getDefaultDueDate,
  validateAndBuildSalesInvoicePayload,
  type DraftSalesInvoiceLineState,
} from "@/components/erp/sales/invoices/salesInvoiceLineUtils";
import { type AnalyticDimensionSelection } from "@/components/erp/finance/shared/AnalyticDimensionSelectors";
import { useCreateSalesInvoiceMasterData } from "@/components/erp/sales/invoices/useCreateSalesInvoiceMasterData";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { resolveScopeMeta } from "@/lib/workspace/nav/scopeMeta";
import {
  createSalesInvoice,
  resolveSalesPrices,
} from "@/lib/workspace/workspaceClient";

/**
 * Coordinates master-data loading, Sales Order / Manual Invoice mode state,
 * totals calculation, and submission for `/sales/invoices/create`.
 */
export function useCreateSalesInvoiceForm() {
  const router = useRouter();
  const branchScope = useModuleBranchScope();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { effectiveBranchId } = branchScope;
  const workspaceTimezone = branchScope.context
    ? resolveScopeMeta(
        branchScope.context,
        effectiveBranchId || branchScope.selectedScope,
      ).timezone
    : "Asia/Jakarta";

  const [salesOrderId, setSalesOrderId] = useState(() =>
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("so_id") ?? "")
      : "",
  );
  const [customerId, setCustomerId] = useState(() =>
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("customer_id") ?? "")
      : "",
  );
  const [dueDate, setDueDate] = useState(() => getDefaultDueDate(30, workspaceTimezone));
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [invoiceMode, setInvoiceMode] = useState<SalesInvoiceMode>("FULL");
  const [selectedDoIds, setSelectedDoIds] = useState<string[]>([]);
  const [progressPercent, setProgressPercent] = useState("30");
  const [progressLabel, setProgressLabel] = useState("");
  const [autoAllocateNsfp, setAutoAllocateNsfp] = useState(true);
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");
  const [currencyCode, setCurrencyCode] = useState("IDR");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [dimensions, setDimensions] = useState<AnalyticDimensionSelection>({
    costCenterId: "",
    departmentId: "",
    projectId: "",
  });
  const [notes, setNotes] = useState("");
  const [submitIntent, setSubmitIntent] = useState<"issue" | "draft">("issue");
  const { submitting, runMutation } = useErpMutation(feedback);

  const { lines, addLine, updateLine: rawUpdateLine, removeLine } =
    useErpDraftLines<DraftSalesInvoiceLineState>({
      createLine: createEmptyDraftSalesInvoiceLine,
      keyPrefix: "inv-line",
    });

  const handleInvoicableOrdersLoaded = useCallback((invoicable: SalesOrderDto[]) => {
    setSalesOrderId((prev) =>
      invoicable.some((so) => so.id === prev) ? prev : "",
    );
  }, []);

  const { orders, deliveryOrders, customers, products, loadingMaster } =
    useCreateSalesInvoiceMasterData({
      effectiveBranchId,
      handleApiError,
      onInvoicableOrdersLoaded: handleInvoicableOrdersLoaded,
    });

  const selectedOrder = useMemo(
    () => orders.find((so) => so.id === salesOrderId) ?? null,
    [orders, salesOrderId],
  );

  const orderDeliveryOrders = useMemo(
    () =>
      selectedOrder
        ? deliveryOrders.filter((d) => d.sales_order_id === selectedOrder.id)
        : [],
    [deliveryOrders, selectedOrder],
  );

  const selectedDeliveryOrders = useMemo(
    () => orderDeliveryOrders.filter((d) => selectedDoIds.includes(d.id)),
    [orderDeliveryOrders, selectedDoIds],
  );

  const effectiveCustomerId = selectedOrder?.customer_id ?? customerId;

  const updateLine = useCallback(
    (key: string, patch: Partial<DraftSalesInvoiceLineState>) => {
      rawUpdateLine(key, patch);
      const affectsPrice =
        ("product_id" in patch || "qty" in patch) &&
        !("unit_price" in patch && patch.product_id === undefined);
      if (!affectsPrice) return;

      const existing = lines.find((l) => l.key === key);
      const nextProductId = patch.product_id ?? existing?.product_id ?? "";
      const nextQty = Number(patch.qty ?? existing?.qty ?? 1) || 1;
      if (!nextProductId || nextQty <= 0) return;

      void resolveSalesPrices({
        branch_id: effectiveBranchId || undefined,
        customer_id: effectiveCustomerId || undefined,
        currency_code: currencyCode || "IDR",
        lines: [{ product_id: nextProductId, qty: nextQty }],
      }).then((res) => {
        const match = res.ok ? res.data?.data[0] : undefined;
        if (match) {
          rawUpdateLine(key, { unit_price: String(match.unit_price) });
        }
      });
    },
    [rawUpdateLine, lines, effectiveBranchId, effectiveCustomerId, currencyCode],
  );

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === effectiveCustomerId) ?? null,
    [customers, effectiveCustomerId],
  );

  const applyCustomerDueDate = useCallback(
    (nextCustomerId: string) => {
      if (dueDateTouched) return;
      const matched = customers.find((c) => c.id === nextCustomerId);
      if (matched) {
        setDueDate(getDefaultDueDate(matched.payment_terms_days, workspaceTimezone));
      }
    },
    [customers, dueDateTouched, workspaceTimezone],
  );

  function handleSalesOrderChange(nextSalesOrderId: string) {
    setSalesOrderId(nextSalesOrderId);
    setSelectedDoIds([]);
    if (nextSalesOrderId) {
      const matchedOrder = orders.find((so) => so.id === nextSalesOrderId);
      if (matchedOrder) {
        applyCustomerDueDate(matchedOrder.customer_id);
        if (matchedOrder.currency_code) {
          setCurrencyCode(matchedOrder.currency_code);
          setExchangeRate(String(matchedOrder.exchange_rate ?? 1));
        }
        if ((matchedOrder.invoiced_progress_percent ?? 0) > 0) {
          setInvoiceMode("PROGRESS_TERMIN");
          const remainingPct = Math.max(
            0,
            Math.round((100 - (matchedOrder.invoiced_progress_percent ?? 0)) * 100) / 100,
          );
          setProgressPercent(String(remainingPct || 100));
        } else {
          setInvoiceMode("FULL");
        }
      }
    } else {
      setInvoiceMode("FULL");
    }
  }

  function toggleDoSelection(doId: string) {
    setSelectedDoIds((prev) =>
      prev.includes(doId) ? prev.filter((id) => id !== doId) : [...prev, doId],
    );
  }

  function handleCustomerChange(nextCustomerId: string) {
    setCustomerId(nextCustomerId);
    if (nextCustomerId) {
      applyCustomerDueDate(nextCustomerId);
    }
  }

  function handleDueDateChange(nextDueDate: string) {
    setDueDateTouched(true);
    setDueDate(nextDueDate);
  }

  const totals = useMemo(
    () =>
      selectedOrder
        ? calculateSalesOrderPreviewTotals(
            selectedOrder,
            invoiceMode,
            Number(progressPercent) || 0,
            selectedDeliveryOrders,
          )
        : calculateDraftSalesInvoiceTotals(lines),
    [selectedOrder, invoiceMode, progressPercent, selectedDeliveryOrders, lines],
  );

  const lineCount = selectedOrder ? selectedOrder.lines.length : lines.length;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validation = validateAndBuildSalesInvoicePayload({
      effectiveBranchId,
      salesOrderId,
      invoiceMode,
      deliveryOrderIds: selectedDoIds,
      progressPercent,
      progressLabel,
      autoAllocateNsfp: taxInvoiceNo.trim() ? false : autoAllocateNsfp,
      customerId,
      dueDate,
      taxInvoiceNo,
      currencyCode,
      exchangeRate,
      costCenterId: dimensions.costCenterId,
      departmentId: dimensions.departmentId,
      projectId: dimensions.projectId,
      notes,
      lines,
    });
    if (!validation.ok) {
      feedback.setErrorMessage(validation.error);
      return;
    }

    const saveAsDraft = submitIntent === "draft";
    const fallbackError = saveAsDraft
      ? "Failed to save Sales Invoice draft."
      : "Failed to issue Sales Invoice.";

    await runMutation(
      () =>
        createSalesInvoice({
          ...validation.payload,
          save_as_draft: saveAsDraft,
        }),
      {
        errorFallback: fallbackError,
        onSuccess: (res) => {
          if (!res.data?.data) {
            feedback.handleApiError(res.data, fallbackError);
            return;
          }
          router.push(`/sales/invoices/${res.data.data.id}`);
        },
      },
    );
  }

  return {
    branchScope,
    feedback,
    loadingMaster,
    submitting,
    submitIntent,
    setSubmitIntent,
    orders,
    customers,
    products,
    salesOrderId,
    selectedOrder,
    handleSalesOrderChange,
    customerId,
    selectedCustomer,
    handleCustomerChange,
    dueDate,
    handleDueDateChange,
    invoiceMode,
    setInvoiceMode,
    orderDeliveryOrders,
    selectedDoIds,
    toggleDoSelection,
    progressPercent,
    setProgressPercent,
    progressLabel,
    setProgressLabel,
    autoAllocateNsfp,
    setAutoAllocateNsfp,
    taxInvoiceNo,
    setTaxInvoiceNo,
    currencyCode,
    setCurrencyCode,
    exchangeRate,
    setExchangeRate,
    dimensions,
    setDimensions,
    notes,
    setNotes,
    lines,
    addLine,
    updateLine,
    removeLine,
    totals,
    lineCount,
    handleSubmit,
  };
}
