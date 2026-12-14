import type { SupplierBillDto } from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

export type SupplierBillSortKey =
  | "number"
  | "supplier"
  | "due_date"
  | "creator"
  | "total"
  | "status";

export const BILL_SORT_DEFAULT_DIRS: Partial<Record<SupplierBillSortKey, ErpSortDir>> = {
  number: "desc",
  supplier: "asc",
  due_date: "asc",
  creator: "asc",
  total: "desc",
  status: "asc",
};

const SUPPLIER_BILL_TONE_OVERRIDES = {
  DRAFT: "neutral",
  PENDING_VERIFICATION: "warning",
} as const;

/**
 * Semantic status pill tone used across Supplier Bills list and detail workspaces.
 */
export function resolveSupplierBillBadgeTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, SUPPLIER_BILL_TONE_OVERRIDES);
}

/**
 * Formats secondary vendor invoice and PO references for Supplier Bill rows and cards.
 */
export function formatSupplierBillRef(bill: SupplierBillDto): string {
  const vendorRef = bill.vendor_invoice_no ? `Inv: ${bill.vendor_invoice_no}` : "No vendor ref";
  return bill.po_number ? `${vendorRef} · PO: ${bill.po_number}` : vendorRef;
}

export type BillStatusFilter =
  | "ALL"
  | "DRAFT"
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "APPROVED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "CANCELLED";

export const BILL_STATUS_LABELS: ReadonlyArray<StatusLabelOption<BillStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_VERIFICATION", label: "Pending Verification" },
  { key: "VERIFIED", label: "Verified" },
  { key: "APPROVED", label: "Approved" },
  { key: "PARTIALLY_PAID", label: "Partially Paid" },
  { key: "PAID", label: "Paid" },
  { key: "CANCELLED", label: "Cancelled" },
];

export const BILL_REDIRECT_KEYS = ["created", "mode"] as const;

export const resolveBillCleanHref = () => "/purchasing/bills";

export const buildBillRedirectBanner = createModeRedirectBannerBuilder({
  modes: {
    submitted: (created) => ({
      kind: "notice",
      text: `Supplier Bill ${created} created and sent to Finance for 3-way match verification.`,
    }),
    submit_failed: (created) => ({
      kind: "error",
      text: `Draft Supplier Bill ${created} saved, but automatic submission failed. Click Submit for 3-Way Match in the table below.`,
    }),
  },
  fallback: (created) => ({
    kind: "notice",
    text: `Draft Supplier Bill ${created} created.`,
  }),
});

/**
 * Matches a supplier bill against a lower-cased workspace search query.
 */
export function matchesBillSearch(bill: SupplierBillDto, query: string): boolean {
  if (bill.bill_number.toLowerCase().includes(query)) return true;
  if ((bill.vendor_invoice_no ?? "").toLowerCase().includes(query)) return true;
  if ((bill.tax_invoice_no ?? "").toLowerCase().includes(query)) return true;
  if ((bill.po_number ?? "").toLowerCase().includes(query)) return true;
  if ((bill.supplier_name ?? "").toLowerCase().includes(query)) return true;
  return bill.lines.some((line) => line.description.toLowerCase().includes(query));
}
