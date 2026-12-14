"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useState, type FormEvent } from "react";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import type { UpdateSupplierBillPayload } from "@/lib/workspace/workspaceClient";
import { isPurchaseOrderApproved } from "../purchaseOrderShareUtils";
import {
  buildInitialDraftBillEditFields,
  buildUpdateSupplierBillPayload,
  canSubmitDraftSupplierBill,
  hasDraftSupplierBillChanges,
  validateDraftSupplierBillEdit,
  type DraftSupplierBillEditFields,
} from "./draftSupplierBillEditUtils";
import {
  buildDraftBillLinesFromBill,
  buildDraftBillLinesFromPo,
  calculateDraftBillTotals,
  createEmptyBillLine,
  formatBillDraftItemsSummary,
  type DraftBillLineState,
} from "./supplierBillLineUtils";

interface UseDraftSupplierBillEditOptions {
  open: boolean;
  bill: SupplierBillDto | null;
  suppliers: SupplierDto[];
  orders: PurchaseOrderDto[];
  onSubmit: (billId: string, payload: UpdateSupplierBillPayload) => Promise<boolean>;
}

export function useDraftSupplierBillEdit({
  open,
  bill,
  suppliers,
  orders,
  onSubmit,
}: UseDraftSupplierBillEditOptions) {
  const isOpen = open && Boolean(bill);
  const [fields, setFields] = useState<DraftSupplierBillEditFields>(() =>
    buildInitialDraftBillEditFields(bill),
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const { lines, allocateKey, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftBillLineState>({
      createInitialLines: () =>
        bill ? buildDraftBillLinesFromBill(bill) : [createEmptyBillLine("edit-bill-line-1")],
      createLine: createEmptyBillLine,
      keyPrefix: "edit-bill-line",
      initialKeyCounter: (bill?.lines.length ?? 0) + 1,
    });

  const [prevBill, setPrevBill] = useState<SupplierBillDto | null>(bill);
  const [prevOpen, setPrevOpen] = useState(isOpen);

  if (bill !== prevBill || isOpen !== prevOpen) {
    setPrevBill(bill);
    setPrevOpen(isOpen);
    if (isOpen && bill) {
      setFields(buildInitialDraftBillEditFields(bill));
      replaceLines(buildDraftBillLinesFromBill(bill));
      setLocalError(null);
    }
  }

  const branchOrders = bill
    ? orders.filter(
        (po) => po.branch_id === bill.branch_id && isPurchaseOrderApproved(po.status),
      )
    : [];
  const selectedPo = branchOrders.find((po) => po.id === fields.poId) ?? null;
  const selectedSupplier = suppliers.find((s) => s.id === fields.supplierId) ?? null;
  const totals = calculateDraftBillTotals(lines);
  const itemsSummary = formatBillDraftItemsSummary(lines, totals.totalQty);
  const canSubmit = canSubmitDraftSupplierBill(fields, lines);
  const isDirty = bill ? hasDraftSupplierBillChanges(bill, fields, lines) : false;

  const updateField = useCallback(
    <K extends keyof DraftSupplierBillEditFields>(
      key: K,
      value: DraftSupplierBillEditFields[K],
    ) => {
      setFields((prev) => ({ ...prev, [key]: value }));
      setLocalError(null);
    },
    [],
  );

  const setSupplierId = useCallback(
    (nextSupplierId: string) => updateField("supplierId", nextSupplierId),
    [updateField],
  );
  const setPoId = useCallback(
    (nextPoId: string) => updateField("poId", nextPoId),
    [updateField],
  );
  const setVendorInvoiceNo = useCallback(
    (nextValue: string) => updateField("vendorInvoiceNo", nextValue),
    [updateField],
  );
  const setTaxInvoiceNo = useCallback(
    (nextValue: string) => updateField("taxInvoiceNo", nextValue),
    [updateField],
  );
  const setDueDate = useCallback(
    (nextValue: string) => updateField("dueDate", nextValue),
    [updateField],
  );
  const setNotes = useCallback(
    (nextValue: string) => updateField("notes", nextValue),
    [updateField],
  );

  const updateLineAndClearError = useCallback(
    (key: string, patch: Partial<DraftBillLineState>) => {
      updateLine(key, patch);
      setLocalError(null);
    },
    [updateLine],
  );

  const applyPoLines = useCallback(
    (po: PurchaseOrderDto) => {
      if (po.lines.length === 0) return;
      replaceLines(buildDraftBillLinesFromPo(po, allocateKey));
      setLocalError(null);
    },
    [allocateKey, replaceLines],
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bill || !isDirty) return;

    const validationError = validateDraftSupplierBillEdit(fields, lines);
    if (validationError) {
      setLocalError(validationError);
      return;
    }

    setLocalError(null);
    await onSubmit(bill.id, buildUpdateSupplierBillPayload(fields, lines));
  }

  return {
    isOpen,
    supplierId: fields.supplierId,
    setSupplierId,
    poId: fields.poId,
    setPoId,
    vendorInvoiceNo: fields.vendorInvoiceNo,
    setVendorInvoiceNo,
    taxInvoiceNo: fields.taxInvoiceNo,
    setTaxInvoiceNo,
    dueDate: fields.dueDate,
    setDueDate,
    notes: fields.notes,
    setNotes,
    lines,
    addLine,
    updateLine: updateLineAndClearError,
    removeLine,
    applyPoLines,
    branchOrders,
    selectedPo,
    selectedSupplier,
    totals,
    itemsSummary,
    canSubmit,
    isDirty,
    localError,
    handleSubmit,
  };
}
