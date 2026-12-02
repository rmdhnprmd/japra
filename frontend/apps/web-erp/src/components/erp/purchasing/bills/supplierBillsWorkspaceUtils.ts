import type { SupplierBillDto } from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";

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
