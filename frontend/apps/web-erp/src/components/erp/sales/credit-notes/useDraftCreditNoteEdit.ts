"use client";

import type { ProductDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import {
  calculateDraftCreditNoteTotals,
  createEmptyDraftCreditNoteLine,
  hydrateDraftCreditNoteLines,
  type DraftCreditNoteLineState,
  type HydratableCreditNoteLine,
} from "@/components/erp/sales/credit-notes/creditNoteLineUtils";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { fetchInventoryProducts } from "@/lib/workspace/workspaceClient";

/**
 * Product-catalog loader and line-item editor state for the Draft Credit Note
 * edit modal, aligned with `useDraftSalesEdit`.
 */
export function useDraftCreditNoteEdit(
  documentKey: string | null,
  branchId: string | null | undefined,
  initialLines: ReadonlyArray<HydratableCreditNoteLine> | null,
) {
  const [products, setProducts] = useState<ProductDto[]>([]);
  const fetchKey = documentKey ? `${documentKey}:${branchId ?? ""}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loadingProducts = Boolean(fetchKey && loadedKey !== fetchKey);

  const createLine = useCallback(
    (key: string) => createEmptyDraftCreditNoteLine(key),
    [],
  );

  const { lines, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftCreditNoteLineState>({
      createInitialLines: () => [createEmptyDraftCreditNoteLine("line-1")],
      createLine,
    });

  useEffect(() => {
    if (!documentKey || !initialLines) return;
    replaceLines(hydrateDraftCreditNoteLines(initialLines));
  }, [documentKey, initialLines, replaceLines]);

  useEffect(() => {
    if (!fetchKey) return;
    let active = true;

    void fetchInventoryProducts({ branch_id: branchId || undefined }).then(
      (res) => {
        if (!active) return;
        if (res.ok && res.data) {
          setProducts(res.data.data);
        }
        setLoadedKey(fetchKey);
      },
    );

    return () => {
      active = false;
    };
  }, [fetchKey, branchId]);

  const totals = calculateDraftCreditNoteTotals(lines);

  function validateLines(): string | null {
    if (
      lines.length === 0 ||
      lines.some((line) => {
        const qty = Number(line.qty);
        const unitPrice = Number(line.unit_price);
        return (
          Number.isNaN(qty) ||
          qty <= 0 ||
          Number.isNaN(unitPrice) ||
          unitPrice < 0
        );
      })
    ) {
      return "Enter a quantity greater than 0 and valid unit credit amount on every line.";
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
