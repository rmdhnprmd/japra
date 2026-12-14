import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { formatIsoDateInTimezone } from "@/lib/workspace/formatters";
import {
  buildDraftBillLinesFromPo,
  serializeDraftBillLines,
  type DraftBillLineState,
} from "./supplierBillLineUtils";

export function defaultSupplierBillDueDate(
  days = 30,
  timezone?: string | null,
): string {
  const safeDays = Number.isFinite(days) && days >= 0 ? days : 30;
  return formatIsoDateInTimezone(
    new Date(Date.now() + safeDays * 86_400_000),
    timezone,
  );
}

export function isUntouchedSingleBillLine(lines: readonly DraftBillLineState[]): boolean {
  return (
    lines.length === 1 &&
    !lines[0].description.trim() &&
    Number(lines[0].unit_price) === 0
  );
}

export function countValidBillLines(lines: DraftBillLineState[]): number {
  return lines.filter(
    (l) =>
      l.description.trim().length > 0 &&
      (Number(l.qty) || 0) > 0 &&
      (Number(l.unit_price) || 0) > 0,
  ).length;
}

export function resolveSupplierBillPrefill(input: {
  prefillPoId: string;
  prefillSupplierId: string;
  suppliers: SupplierDto[];
  linkableOrders: PurchaseOrderDto[];
  timezone: string;
  allocateKey: () => string;
}): {
  poId?: string;
  supplierId?: string;
  dueDate?: string;
  lines?: DraftBillLineState[];
} | null {
  const matchedPo = input.prefillPoId
    ? input.linkableOrders.find((po) => po.id === input.prefillPoId)
    : undefined;
  if (matchedPo) {
    const sup = matchedPo.supplier_id
      ? input.suppliers.find((s) => s.id === matchedPo.supplier_id)
      : undefined;
    return {
      poId: matchedPo.id,
      supplierId: matchedPo.supplier_id || undefined,
      dueDate: sup ? defaultSupplierBillDueDate(sup.payment_terms_days, input.timezone) : undefined,
      lines:
        matchedPo.lines.length > 0
          ? buildDraftBillLinesFromPo(matchedPo, input.allocateKey)
          : undefined,
    };
  }
  const matchedSupplier = input.prefillSupplierId
    ? input.suppliers.find((s) => s.id === input.prefillSupplierId)
    : undefined;
  if (!matchedSupplier) return null;
  return {
    supplierId: matchedSupplier.id,
    dueDate: defaultSupplierBillDueDate(matchedSupplier.payment_terms_days, input.timezone),
  };
}

export function validateAndBuildSupplierBillPayload(input: {
  effectiveBranchId: string;
  supplierId: string;
  poId: string;
  vendorInvoiceNo: string;
  taxInvoiceNo: string;
  dueDate: string;
  notes: string;
  lines: DraftBillLineState[];
}):
  | { ok: false; error: string }
  | {
      ok: true;
      payload: {
        branch_id: string;
        supplier_id: string;
        purchase_order_id?: string;
        vendor_invoice_no?: string;
        tax_invoice_no?: string;
        due_date: string;
        notes?: string;
        lines: ReturnType<typeof serializeDraftBillLines>;
      };
    } {
  if (!input.effectiveBranchId) {
    return {
      ok: false,
      error: "Select a target branch before creating a supplier bill.",
    };
  }
  if (!input.supplierId) {
    return { ok: false, error: "Select a supplier first." };
  }
  if (!input.dueDate) {
    return { ok: false, error: "Specify a due date." };
  }
  if (
    input.lines.length === 0 ||
    input.lines.some(
      (l) =>
        !l.description.trim() ||
        (Number(l.qty) || 0) <= 0 ||
        (Number(l.unit_price) || 0) <= 0,
    )
  ) {
    return {
      ok: false,
      error:
        "Enter a description, quantity greater than 0, and unit price greater than 0 on every bill line.",
    };
  }

  return {
    ok: true,
    payload: {
      branch_id: input.effectiveBranchId,
      supplier_id: input.supplierId,
      purchase_order_id: input.poId || undefined,
      vendor_invoice_no: input.vendorInvoiceNo.trim() || undefined,
      tax_invoice_no: input.taxInvoiceNo.trim() || undefined,
      due_date: input.dueDate,
      notes: input.notes.trim() || undefined,
      lines: serializeDraftBillLines(input.lines),
    },
  };
}
