"use client";

import type { CustomerDto, ProductDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { useCallback, useMemo, useState } from "react";
import {
  calculateDraftSalesTotals,
  createEmptyDraftSalesLine,
  findLineDiscountExceedingSubtotal,
  type DraftSalesLineState,
} from "@/components/erp/sales/shared/salesLineUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import {
  useErpDraftSubmit,
  type ErpDraftSubmitMode,
} from "@/components/erp/shared/hooks/useErpDraftSubmit";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  fetchCustomers,
  fetchInventoryProducts,
  resolveSalesPrices,
} from "@/lib/workspace/workspaceClient";

/**
 * Shared draft state, master-data loader, branch scoping, price-list auto-resolution,
 * and line-item helpers for multi-item B2B Sales document creation forms (Quotations and Sales Orders).
 */
export function useSalesDocumentDraft<TAction extends string = "submit">(
  defaultSubmitMode: ErpDraftSubmitMode<TAction> = "draft",
) {
  const branchScope = useModuleBranchScope();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { effectiveBranchId } = branchScope;
  const { submittingMode, setSubmitMode, executeDraftOrSubmit } =
    useErpDraftSubmit<TAction>(feedback, defaultSubmitMode);

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const [customerId, setCustomerIdState] = useState(() =>
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("customer_id") ?? "")
      : "",
  );
  const [currencyCode, setCurrencyCodeState] = useState("IDR");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [notes, setNotes] = useState("");
  const createLine = useCallback(
    (key: string) => createEmptyDraftSalesLine(key, products, false),
    [products],
  );
  const { lines, addLine, updateLine: rawUpdateLine, removeLine } =
    useErpDraftLines<DraftSalesLineState>({
      createInitialLines: () => [createEmptyDraftSalesLine("line-1")],
      createLine,
    });

  const refreshPricesForLines = useCallback(
    async (
      targetLines: DraftSalesLineState[],
      targetCustomerId: string,
      targetCurrency: string,
    ) => {
      const resolvable = targetLines.filter(
        (l) => Boolean(l.product_id) && (Number(l.qty) || 0) > 0,
      );
      if (resolvable.length === 0) return;

      const res = await resolveSalesPrices({
        branch_id: effectiveBranchId || undefined,
        customer_id: targetCustomerId || undefined,
        currency_code: targetCurrency || "IDR",
        lines: resolvable.map((l) => ({
          product_id: l.product_id,
          qty: Number(l.qty) || 1,
          uom_name: l.uom_name || undefined,
        })),
      });
      if (!res.ok || !res.data?.data) return;

      res.data.data.forEach((resolved, idx) => {
        const line = resolvable[idx];
        if (!line) return;
        rawUpdateLine(line.key, { unit_price: String(resolved.unit_price) });
      });
    },
    [effectiveBranchId, rawUpdateLine],
  );

  const setCustomerId = useCallback(
    (nextCustomerId: string) => {
      setCustomerIdState(nextCustomerId);
      void refreshPricesForLines(lines, nextCustomerId, currencyCode);
    },
    [lines, currencyCode, refreshPricesForLines],
  );

  const setCurrencyCode = useCallback(
    (nextCurrency: string) => {
      setCurrencyCodeState(nextCurrency);
      void refreshPricesForLines(lines, customerId, nextCurrency);
    },
    [lines, customerId, refreshPricesForLines],
  );

  const updateLine = useCallback(
    (key: string, patch: Partial<DraftSalesLineState>) => {
      rawUpdateLine(key, patch);

      const affectsPrice =
        ("product_id" in patch || "qty" in patch || "uom_name" in patch) &&
        !("unit_price" in patch && patch.product_id === undefined);
      if (!affectsPrice) return;

      const existing = lines.find((l) => l.key === key);
      const nextProductId = patch.product_id ?? existing?.product_id ?? "";
      const nextQty = Number(patch.qty ?? existing?.qty ?? 1) || 1;
      const nextUom = patch.uom_name ?? existing?.uom_name ?? "";
      if (!nextProductId || nextQty <= 0) return;

      void resolveSalesPrices({
        branch_id: effectiveBranchId || undefined,
        customer_id: customerId || undefined,
        currency_code: currencyCode || "IDR",
        lines: [
          {
            product_id: nextProductId,
            qty: nextQty,
            uom_name: nextUom || undefined,
          },
        ],
      }).then((res) => {
        const match = res.ok ? res.data?.data[0] : undefined;
        if (match) {
          rawUpdateLine(key, { unit_price: String(match.unit_price) });
        }
      });
    },
    [rawUpdateLine, lines, effectiveBranchId, customerId, currencyCode],
  );

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [custRes, prodRes] = await Promise.all([
        fetchCustomers(),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      else handleApiError(custRes.data, "Failed to load customers.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      else handleApiError(prodRes.data, "Failed to load product catalog.");
    },
    [effectiveBranchId, handleApiError],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId],
  );

  const totals = calculateDraftSalesTotals(lines);
  const selectedItemCount = lines.filter((l) => Boolean(l.product_id)).length;

  function validateBaseDraft(documentLabel: string): boolean {
    if (!effectiveBranchId) {
      feedback.setErrorMessage(
        `Select a target branch before creating a ${documentLabel}.`,
      );
      return false;
    }
    if (!customerId) {
      feedback.setErrorMessage("Select a customer first.");
      return false;
    }
    if (
      lines.length === 0 ||
      lines.some((l) => !l.product_id || (Number(l.qty) || 0) <= 0)
    ) {
      feedback.setErrorMessage(
        "Select a SKU and enter a quantity greater than 0 on every item.",
      );
      return false;
    }
    const invalidDiscount = findLineDiscountExceedingSubtotal(lines);
    if (invalidDiscount) {
      feedback.setErrorMessage(
        `Item #${invalidDiscount.index + 1}: discount cannot exceed line subtotal (${formatIdr(invalidDiscount.grossSubtotal)}).`,
      );
      return false;
    }
    return true;
  }

  return {
    branchScope,
    feedback,
    customers,
    products,
    loadingMaster,
    customerId,
    setCustomerId,
    selectedCustomer,
    currencyCode,
    setCurrencyCode,
    exchangeRate,
    setExchangeRate,
    notes,
    setNotes,
    lines,
    addLine,
    updateLine,
    removeLine,
    totals,
    selectedItemCount,
    submittingMode,
    setSubmitMode,
    executeDraftOrSubmit,
    validateBaseDraft,
  };
}
