import type { SalesQuotationDto, SalesQuotationStatus } from "@japra/api-contract";
import { matchesSalesDocumentSearch } from "@/components/erp/sales/shared/salesDocumentUtils";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";

export type QuotationStatusFilter = "ALL" | SalesQuotationStatus;

export const QUOTATION_STATUS_LABELS: ReadonlyArray<StatusLabelOption<QuotationStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "SENT", label: "Sent" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "CONVERTED", label: "Converted" },
  { key: "REJECTED", label: "Rejected" },
  { key: "EXPIRED", label: "Expired" },
  { key: "CANCELLED", label: "Cancelled" },
];

export function resolveQuotationDisplayStatus(
  quotation: Pick<SalesQuotationDto, "status" | "converted_sales_order_id">,
): SalesQuotationStatus {
  if (quotation.status === "CONVERTED" || Boolean(quotation.converted_sales_order_id)) {
    return "CONVERTED";
  }
  return quotation.status;
}

export const QUOTATION_REDIRECT_KEYS = ["created", "mode"] as const;

export const resolveQuotationCleanHref = () => "/sales/quotations";

export const buildQuotationRedirectBanner = createModeRedirectBannerBuilder({
  modes: {
    sent: (created) => ({
      kind: "notice",
      text: `Sales Quotation ${created} created and marked as Sent.`,
    }),
    send_failed: (created) => ({
      kind: "error",
      text: `Draft Sales Quotation ${created} saved, but automatic transition to Sent failed. Click Mark Sent in the list below.`,
    }),
  },
  fallback: (created) => ({
    kind: "notice",
    text: `Draft Sales Quotation ${created} created.`,
  }),
});

/**
 * Matches a sales quotation against a lower-cased workspace search query.
 */
export function matchesQuotationSearch(sq: SalesQuotationDto, query: string): boolean {
  return matchesSalesDocumentSearch(sq.quotation_number, sq, query);
}
