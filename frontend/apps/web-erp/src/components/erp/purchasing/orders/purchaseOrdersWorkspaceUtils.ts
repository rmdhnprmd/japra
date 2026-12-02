import type { PurchaseOrderDto } from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";

export type PoStatusFilter =
  | "ALL"
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "PARTIALLY_RECEIVED"
  | "FULLY_RECEIVED"
  | "CLOSED"
  | "CANCELLED";

export const PO_STATUS_LABELS: ReadonlyArray<StatusLabelOption<PoStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "PARTIALLY_RECEIVED", label: "Partially Received" },
  { key: "FULLY_RECEIVED", label: "Fully Received" },
  { key: "CLOSED", label: "Closed" },
  { key: "CANCELLED", label: "Cancelled" },
];

export const PO_REDIRECT_KEYS = ["created", "mode"] as const;

export const resolvePoCleanHref = () => "/purchasing/orders";

export const buildPoRedirectBanner = createModeRedirectBannerBuilder({
  modes: {
    submitted: (created) => ({
      kind: "notice",
      text: `Purchase Order ${created} created and submitted to the Approval Inbox.`,
    }),
    submit_failed: (created) => ({
      kind: "error",
      text: `Draft Purchase Order ${created} saved, but automatic submission failed. Click Submit for Approval in the list below.`,
    }),
  },
  fallback: (created) => ({
    kind: "notice",
    text: `Draft Purchase Order ${created} created.`,
  }),
});

export function matchesPoSearch(po: PurchaseOrderDto, query: string): boolean {
  if (po.po_number.toLowerCase().includes(query)) return true;
  if ((po.supplier_name ?? "").toLowerCase().includes(query)) return true;
  if ((po.supplier_code ?? "").toLowerCase().includes(query)) return true;
  return po.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(query) ||
      (line.product_name ?? "").toLowerCase().includes(query),
  );
}
