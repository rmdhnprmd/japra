"use client";

import type { ProductDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { useCallback, useEffect, useState } from "react";
import {
  calculateDraftSalesTotals,
  createEmptyDraftSalesLine,
  findLineDiscountExceedingSubtotal,
  hydrateDraftSalesLines,
  type DraftSalesLineState,
  type HydratableSalesLine,
} from "@/components/erp/sales/shared/salesLineUtils";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { fetchInventoryProducts } from "@/lib/workspace/workspaceClient";

/**
 * Shared product-catalog loader and line-item editor state for Draft Quotation
 * and Draft Sales Order edit modals.
 */
export function useDraftSalesEdit(
  documentKey: string | null,
  branchId: string | null | undefined,
  initialLines: HydratableSalesLine[] | null,
) {
  const [products, setProducts] = useState<ProductDto[]>([]);
  const fetchKey = documentKey ? `${documentKey}:${branchId ?? ""}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loadingProducts = Boolean(fetchKey && loadedKey !== fetchKey);

  const createLine = useCallback(
    (key: string) => createEmptyDraftSalesLine(key, products, false),
    [products],
  );
  const { lines, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftSalesLineState>({
      createInitialLines: () => [createEmptyDraftSalesLine("line-1")],
      createLine,
    });

  useEffect(() => {
    if (!documentKey || !initialLines) return;
    replaceLines(hydrateDraftSalesLines(initialLines));
  }, [documentKey, initialLines, replaceLines]);

  useEffect(() => {
    if (!fetchKey) return;
    let active = true;

    void fetchInventoryProducts({ branch_id: branchId || undefined }).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setProducts(res.data.data);
      }
      setLoadedKey(fetchKey);
    });

    return () => {
      active = false;
    };
  }, [fetchKey, branchId]);

  const totals = calculateDraftSalesTotals(lines);

  function validateLines(): string | null {
    if (lines.length === 0 || lines.some((l) => !l.product_id)) {
      return "Select a product for every line item.";
    }
    if (lines.some((l) => !(Number(l.qty) > 0))) {
      return "Every line item must have a quantity greater than 0.";
    }
    const invalidDiscount = findLineDiscountExceedingSubtotal(lines);
    if (invalidDiscount) {
      return `Item #${invalidDiscount.index + 1}: discount cannot exceed line subtotal (${formatIdr(invalidDiscount.grossSubtotal)}).`;
    }
    return null;
  }

  return {
    products,
    loadingProducts,
    lines,
    addLine,
    updateLine,
    removeLine,
    totals,
    validateLines,
  };
}
