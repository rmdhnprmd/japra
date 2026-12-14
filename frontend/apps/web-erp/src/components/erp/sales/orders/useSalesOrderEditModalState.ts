import type { SalesOrderDto } from "@japra/api-contract";
import { type FormEvent, useState } from "react";
import type { SalesOrderPaymentTerms } from "@/components/erp/sales/orders/SalesOrderDetailsSection";
import { formatSalesDraftItemsSummary } from "@/components/erp/sales/shared/SalesDraftEditBlocks";
import {
  areDraftSalesLinesEqual,
  type DraftSalesLineState,
  serializeDraftSalesOrderLines,
} from "@/components/erp/sales/shared/salesLineUtils";
import { useDraftSalesEdit } from "@/components/erp/sales/shared/useDraftSalesEdit";

export interface UpdateDraftSalesOrderPayload {
  payment_terms_type: SalesOrderPaymentTerms;
  has_special_discount: boolean;
  notes: string | null;
  lines: ReturnType<typeof serializeDraftSalesOrderLines>;
}

interface UseSalesOrderEditModalStateParams {
  open: boolean;
  order: SalesOrderDto | null;
  errorMessage: string | null;
  onSave: (
    soId: string,
    payload: UpdateDraftSalesOrderPayload,
  ) => Promise<boolean>;
  onClose: () => void;
}

function hasDraftSalesOrderChanges(
  order: SalesOrderDto,
  paymentTermsType: SalesOrderPaymentTerms,
  effectiveSpecialDiscount: boolean,
  notes: string,
  lines: DraftSalesLineState[],
): boolean {
  const initialNotes = order.notes?.trim() ?? "";
  if (paymentTermsType !== order.payment_terms_type) return true;
  if (effectiveSpecialDiscount !== order.has_special_discount) return true;
  if (notes.trim() !== initialNotes) return true;
  return !areDraftSalesLinesEqual(lines, order.lines ?? []);
}

export function useSalesOrderEditModalState({
  open,
  order,
  errorMessage,
  onSave,
  onClose,
}: UseSalesOrderEditModalStateParams) {
  const isOpen = open && Boolean(order);
  const [paymentTermsType, setPaymentTermsType] =
    useState<SalesOrderPaymentTerms>("CREDIT");
  const [hasSpecialDiscount, setHasSpecialDiscount] = useState(false);
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const edit = useDraftSalesEdit(
    isOpen ? (order?.id ?? null) : null,
    order?.branch_id,
    order?.lines ?? null,
  );

  const [prevOrder, setPrevOrder] = useState<SalesOrderDto | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (order !== prevOrder || isOpen !== prevOpen) {
    setPrevOrder(order);
    setPrevOpen(isOpen);
    if (isOpen && order) {
      setPaymentTermsType(order.payment_terms_type);
      setHasSpecialDiscount(order.has_special_discount);
      setNotes(order.notes ?? "");
      setLocalError(null);
    }
  }

  const hasLineDiscount = edit.totals.discount > 0;
  const effectiveSpecialDiscount = hasSpecialDiscount || hasLineDiscount;

  const canSubmit =
    edit.lines.length > 0 &&
    edit.lines.every((l) => Boolean(l.product_id) && Number(l.qty) > 0);

  const isDirty = order
    ? hasDraftSalesOrderChanges(
        order,
        paymentTermsType,
        effectiveSpecialDiscount,
        notes,
        edit.lines,
      )
    : false;

  const itemsSummary = formatSalesDraftItemsSummary(
    edit.lines,
    edit.totals.totalQty,
  );

  function handlePaymentTermsChange(terms: SalesOrderPaymentTerms) {
    setPaymentTermsType(terms);
    if (localError) setLocalError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!order || !isDirty) return;
    const lineError = edit.validateLines();
    if (lineError) {
      setLocalError(lineError);
      return;
    }
    setLocalError(null);

    const ok = await onSave(order.id, {
      payment_terms_type: paymentTermsType,
      has_special_discount: effectiveSpecialDiscount,
      notes: notes.trim() || null,
      lines: serializeDraftSalesOrderLines(edit.lines),
    });
    if (ok) {
      onClose();
    }
  }

  return {
    isOpen,
    edit,
    paymentTermsType,
    hasSpecialDiscount,
    setHasSpecialDiscount,
    notes,
    setNotes,
    hasLineDiscount,
    canSubmit,
    isDirty,
    itemsSummary,
    displayError: localError ?? errorMessage,
    handlePaymentTermsChange,
    handleSubmit,
  };
}
