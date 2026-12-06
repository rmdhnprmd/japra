"use client";

import type { CustomerDto, ProductDto, SalesOrderDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import {
  calculateDraftSalesInvoiceTotals,
  calculateSalesOrderPreviewTotals,
  createEmptyDraftSalesInvoiceLine,
  getDefaultDueDate,
  INVOICABLE_SALES_ORDER_STATUSES,
  validateAndBuildSalesInvoicePayload,
  type DraftSalesInvoiceLineState,
} from "@/components/erp/sales/invoices/salesInvoiceLineUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  createSalesInvoice,
  fetchCustomers,
  fetchInventoryProducts,
  fetchSalesOrders,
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

  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const [salesOrderId, setSalesOrderId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [dueDate, setDueDate] = useState(() => getDefaultDueDate(30));
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [submitIntent, setSubmitIntent] = useState<"issue" | "draft">("issue");
  const { submitting, runMutation } = useErpMutation(feedback);

  const { lines, addLine, updateLine, removeLine } =
    useErpDraftLines<DraftSalesInvoiceLineState>({
      createLine: createEmptyDraftSalesInvoiceLine,
      keyPrefix: "inv-line",
    });

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [soRes, custRes, prodRes] = await Promise.all([
        fetchSalesOrders({ branch_id: effectiveBranchId || undefined }),
        fetchCustomers(),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;

      if (soRes.ok && soRes.data) {
        const invoicable = soRes.data.data.filter((so) =>
          (INVOICABLE_SALES_ORDER_STATUSES as readonly string[]).includes(so.status),
        );
        setOrders(invoicable);
        setSalesOrderId((prev) =>
          invoicable.some((so) => so.id === prev) ? prev : "",
        );
      } else {
        handleApiError(soRes.data, "Failed to load invoicable Sales Orders.");
      }

      if (custRes.ok && custRes.data) {
        setCustomers(custRes.data.data);
      } else {
        handleApiError(custRes.data, "Failed to load customers.");
      }

      if (prodRes.ok && prodRes.data) {
        setProducts(prodRes.data.data);
      } else {
        handleApiError(prodRes.data, "Failed to load product catalog.");
      }
    },
    [effectiveBranchId, handleApiError],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const selectedOrder = useMemo(
    () => orders.find((so) => so.id === salesOrderId) ?? null,
    [orders, salesOrderId],
  );

  const effectiveCustomerId = selectedOrder?.customer_id ?? customerId;

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === effectiveCustomerId) ?? null,
    [customers, effectiveCustomerId],
  );

  const applyCustomerDueDate = useCallback(
    (nextCustomerId: string) => {
      if (dueDateTouched) return;
      const matched = customers.find((c) => c.id === nextCustomerId);
      if (matched) {
        setDueDate(getDefaultDueDate(matched.payment_terms_days));
      }
    },
    [customers, dueDateTouched],
  );

  function handleSalesOrderChange(nextSalesOrderId: string) {
    setSalesOrderId(nextSalesOrderId);
    if (nextSalesOrderId) {
      const matchedOrder = orders.find((so) => so.id === nextSalesOrderId);
      if (matchedOrder) {
        applyCustomerDueDate(matchedOrder.customer_id);
      }
    }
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
        ? calculateSalesOrderPreviewTotals(selectedOrder)
        : calculateDraftSalesInvoiceTotals(lines),
    [selectedOrder, lines],
  );

  const lineCount = selectedOrder ? selectedOrder.lines.length : lines.length;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validation = validateAndBuildSalesInvoicePayload({
      effectiveBranchId,
      salesOrderId,
      customerId,
      dueDate,
      taxInvoiceNo,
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
          const invoiceNumber = res.data.data.invoice_number;
          const modeQuery = saveAsDraft ? "&mode=draft" : "";
          router.push(
            `/sales/invoices?created=${encodeURIComponent(invoiceNumber)}${modeQuery}`,
          );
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
    taxInvoiceNo,
    setTaxInvoiceNo,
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
