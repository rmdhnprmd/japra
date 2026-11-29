import type { SalesOrderLineDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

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

/**
 * Derives gross subtotal and tax amount for consistent sales card price breakdowns.
 */
export function computeSalesCardAmounts(
  totalAmount: number,
  subtotal: number,
  discountAmount = 0,
): {
  grossSubtotal: number;
  discountAmount: number;
  taxAmount: number;
} {
  const netSubtotal = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.max(0, Math.round((totalAmount - netSubtotal) * 100) / 100);
  return {
    grossSubtotal: subtotal,
    discountAmount,
    taxAmount,
  };
}

/**
 * Formats the secondary subtotal/discount/PPN breakdown displayed beneath the card total.
 */
export function formatSalesBreakdownLabel(
  grossSubtotal: number,
  taxAmount: number,
  discountAmount = 0,
): string | null {
  if (taxAmount <= 0 && discountAmount <= 0) return null;
  const parts = [`Subtotal ${formatIdr(grossSubtotal)}`];
  if (discountAmount > 0) parts.push(`- Disc ${formatIdr(discountAmount)}`);
  if (taxAmount > 0) parts.push(`+ PPN ${formatIdr(taxAmount)}`);
  return parts.join(" ");
}
