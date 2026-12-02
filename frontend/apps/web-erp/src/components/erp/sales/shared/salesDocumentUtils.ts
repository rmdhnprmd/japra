import type { SalesOrderLineDto } from "@japra/api-contract";
import {
  computeDocumentCardAmounts,
  formatDocumentBreakdownLabel,
} from "@/components/erp/shared/documents/documentAmountUtils";

interface SearchableSalesLine {
  sku?: string | null;
  product_name?: string | null;
}

interface SearchableSalesDocument {
  customer_name?: string | null;
  customer_code?: string | null;
  branch_name?: string | null;
  lines: ReadonlyArray<SearchableSalesLine | SalesOrderLineDto>;
}

/**
 * Shared client-side search predicate for Quotations and Sales Orders workspaces.
 */
export function matchesSalesDocumentSearch(
  documentNumber: string,
  doc: SearchableSalesDocument,
  query: string,
): boolean {
  if (documentNumber.toLowerCase().includes(query)) return true;
  if ((doc.customer_name ?? "").toLowerCase().includes(query)) return true;
  if ((doc.customer_code ?? "").toLowerCase().includes(query)) return true;
  if ((doc.branch_name ?? "").toLowerCase().includes(query)) return true;
  return doc.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(query) ||
      (line.product_name ?? "").toLowerCase().includes(query),
  );
}

/**
 * Safely extracts backend machine error codes (e.g. CREDIT_LIMIT_EXCEEDED) from API error payloads.
 */
export function extractApiErrorCode(payload: unknown): string {
  if (payload && typeof payload === "object" && "error" in payload) {
    return String((payload as { error: unknown }).error ?? "");
  }
  return "";
}

export {
  computeDocumentCardAmounts as computeSalesCardAmounts,
  formatDocumentBreakdownLabel as formatSalesBreakdownLabel,
};
