import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import type { PurchasingWithholdingFormState } from "@/components/erp/purchasing/shared/PurchasingWithholdingSection";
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
  isVatCreditable?: boolean;
  currencyCode?: string;
  exchangeRate?: string;
  costCenterId?: string;
  departmentId?: string;
  projectId?: string;
  pph?: PurchasingWithholdingFormState;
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
        is_vat_creditable?: boolean;
        currency_code?: string;
        exchange_rate?: number;
        cost_center_id?: string;
        department_id?: string;
        project_id?: string;
        pph_tax_mapping_id?: string;
        pph_tax_category?: "PPH_23" | "PPH_4_2" | "PPH_22";
        pph_tax_object_code?: string;
        pph_tax_rate?: number;
        pph_dpp_amount?: number;
        pph_withheld_amount?: number;
        pph_certificate_number?: string;
        pph_certificate_date?: string;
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

  const currencyCode = (input.currencyCode || "IDR").toUpperCase();
  const parsedRate = Number(input.exchangeRate);
  const exchangeRate =
    currencyCode === "IDR"
      ? 1
      : Number.isFinite(parsedRate) && parsedRate > 0
        ? parsedRate
        : undefined;
  if (currencyCode !== "IDR" && exchangeRate === undefined) {
    return {
      ok: false,
      error: "Enter a positive exchange rate for non-IDR currency.",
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
      is_vat_creditable: input.isVatCreditable ?? true,
      currency_code: currencyCode,
      exchange_rate: exchangeRate,
      cost_center_id: input.costCenterId || undefined,
      department_id: input.departmentId || undefined,
      project_id: input.projectId || undefined,
      ...(input.pph?.enabled
        ? {
            pph_tax_mapping_id: input.pph.mappingId || undefined,
            pph_tax_category: input.pph.category,
            pph_tax_object_code: input.pph.objectCode.trim() || undefined,
            pph_tax_rate:
              input.pph.taxRate.trim() !== "" ? Number(input.pph.taxRate) : undefined,
            pph_dpp_amount:
              input.pph.dppAmount.trim() !== "" ? Number(input.pph.dppAmount) : undefined,
            pph_withheld_amount:
              input.pph.withheldAmount.trim() !== ""
                ? Number(input.pph.withheldAmount)
                : undefined,
            pph_certificate_number: input.pph.certificateNumber.trim() || undefined,
            pph_certificate_date: input.pph.certificateDate.trim() || undefined,
          }
        : {}),
      due_date: input.dueDate,
      notes: input.notes.trim() || undefined,
      lines: serializeDraftBillLines(input.lines),
    },
  };
}
