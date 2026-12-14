"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useState, type FormEvent } from "react";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import type { UpdatePurchaseOrderPayload } from "@/lib/workspace/workspaceClient";
import {
  areDraftPoLinesEqual,
  buildDraftPoLinesFromOrder,
  calculateDraftPoTotals,
  createEmptyDraftPoLine,
  formatPoDraftItemsSummary,
  serializeDraftPoLines,
  type DraftPoLineState,
} from "./purchaseOrderLineUtils";

interface UseDraftPurchaseOrderEditOptions {
  open: boolean;
  order: PurchaseOrderDto | null;
  suppliers: SupplierDto[];
  products: ProductDto[];
  onSubmit: (poId: string, payload: UpdatePurchaseOrderPayload) => Promise<boolean>;
}

function getInitialDeliveryDate(order: PurchaseOrderDto | null): string {
  return order?.expected_delivery_date ? order.expected_delivery_date.slice(0, 10) : "";
}

function hasDraftPurchaseOrderChanges(
  order: PurchaseOrderDto,
  supplierId: string,
  deliveryDate: string,
  notes: string,
  lines: DraftPoLineState[],
): boolean {
  if (supplierId !== order.supplier_id) return true;
  if (deliveryDate !== getInitialDeliveryDate(order)) return true;
  if (notes.trim() !== (order.notes?.trim() ?? "")) return true;
  return !areDraftPoLinesEqual(lines, order.lines ?? []);
}

export function useDraftPurchaseOrderEdit({
  open,
  order,
  suppliers,
  products,
  onSubmit,
}: UseDraftPurchaseOrderEditOptions) {
  const isOpen = open && Boolean(order);
  const [supplierId, setSupplierId] = useState(order?.supplier_id ?? "");
  const [deliveryDate, setDeliveryDate] = useState(getInitialDeliveryDate(order));
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  const createLine = useCallback(
    (key: string) => createEmptyDraftPoLine(key, products, false, order?.branch_id),
    [order?.branch_id, products],
  );

  const { lines, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftPoLineState>({
      createInitialLines: () =>
        order
          ? buildDraftPoLinesFromOrder(order, products)
          : [createEmptyDraftPoLine("line-1", products, false, null)],
      createLine,
      keyPrefix: "new-line",
      initialKeyCounter: (order?.lines.length ?? 0) + 1,
    });

  const [prevOrder, setPrevOrder] = useState<PurchaseOrderDto | null>(order);
  const [prevOpen, setPrevOpen] = useState(isOpen);

  if (order !== prevOrder || isOpen !== prevOpen) {
    setPrevOrder(order);
    setPrevOpen(isOpen);
    if (isOpen && order) {
      setSupplierId(order.supplier_id);
      setDeliveryDate(getInitialDeliveryDate(order));
      setNotes(order.notes ?? "");
      replaceLines(buildDraftPoLinesFromOrder(order, products));
      setLocalError(null);
    }
  }

  const selectedSupplier = suppliers.find((s) => s.id === supplierId) ?? null;
  const totals = calculateDraftPoTotals(lines);
  const itemsSummary = formatPoDraftItemsSummary(lines, totals.totalQty);

  const canSubmit =
    Boolean(supplierId) &&
    lines.length > 0 &&
    lines.every((l) => Boolean(l.product_id) && Number(l.ordered_qty) > 0);

  const isDirty = order
    ? hasDraftPurchaseOrderChanges(order, supplierId, deliveryDate, notes, lines)
    : false;

  const updateSupplierId = useCallback((nextSupplierId: string) => {
    setSupplierId(nextSupplierId);
    setLocalError(null);
  }, []);

  const updateDeliveryDate = useCallback((nextDate: string) => {
    setDeliveryDate(nextDate);
    setLocalError(null);
  }, []);

  const updateLineAndClearError = useCallback(
    (key: string, patch: Partial<DraftPoLineState>) => {
      updateLine(key, patch);
      setLocalError(null);
    },
    [updateLine],
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!order || !isDirty) return;

    setLocalError(null);
    if (!supplierId) {
      setLocalError("Select a supplier first.");
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.product_id)) {
      setLocalError("Select a SKU on every purchase order line.");
      return;
    }
    if (lines.some((l) => !(Number(l.ordered_qty) > 0))) {
      setLocalError("Quantity must be greater than 0 on every line.");
      return;
    }

    const payload: UpdatePurchaseOrderPayload = {
      supplier_id: supplierId,
      expected_delivery_date: deliveryDate || null,
      notes: notes.trim() || null,
      lines: serializeDraftPoLines(lines),
    };

    await onSubmit(order.id, payload);
  }

  return {
    isOpen,
    supplierId,
    setSupplierId: updateSupplierId,
    deliveryDate,
    setDeliveryDate: updateDeliveryDate,
    notes,
    setNotes,
    lines,
    addLine,
    updateLine: updateLineAndClearError,
    removeLine,
    selectedSupplier,
    totals,
    itemsSummary,
    canSubmit,
    isDirty,
    localError,
    handleSubmit,
  };
}
