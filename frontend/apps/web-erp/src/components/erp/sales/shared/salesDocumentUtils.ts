import type { SalesOrderLineDto } from "@japra/api-contract";
import type { ErpDocumentTableSortConfig } from "@/components/erp/shared/documents/ErpDocumentTableList";
import {
  computeDocumentCardAmounts,
  formatDocumentBreakdownLabel,
} from "@/components/erp/shared/documents/documentAmountUtils";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { buildSalesCustomerPartyRowFields } from "./SalesCustomerPartyMeta";

export type SalesBaseSortKey = "number" | "customer" | "creator" | "total" | "status";

export const SALES_BASE_SORT_DEFAULT_DIRS: Partial<Record<SalesBaseSortKey, ErpSortDir>> = {
  number: "desc",
  customer: "asc",
  creator: "asc",
  total: "desc",
  status: "asc",
};

/**
 * Builds standard ErpDocumentTableList sort column configuration shared across Sales document lists.
 */
export function buildSalesTableSortConfig<TSort extends SalesBaseSortKey | string>(
  sort: Omit<ErpDocumentTableSortConfig<TSort>, "columns"> | undefined,
  middleColumn?: TSort,
): ErpDocumentTableSortConfig<TSort> | undefined {
  if (!sort) return undefined;

  return {
    ...sort,
    columns: {
      document: "number" as TSort,
      party: "customer" as TSort,
      ...(middleColumn ? { middle: middleColumn } : {}),
      creator: "creator" as TSort,
      total: "total" as TSort,
      status: "status" as TSort,
    },
  };
}

interface SearchableSalesLine {
  sku?: string | null;
  product_name?: string | null;
}

interface SearchableSalesDocument {
  customer_name?: string | null;
  customer_code?: string | null;
  customer_pic_name?: string | null;
  customer_location_name?: string | null;
  branch_name?: string | null;
  created_by_name?: string | null;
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
  if ((doc.customer_pic_name ?? "").toLowerCase().includes(query)) return true;
  if ((doc.customer_location_name ?? "").toLowerCase().includes(query)) return true;
  if ((doc.branch_name ?? "").toLowerCase().includes(query)) return true;
  if ((doc.created_by_name ?? "").toLowerCase().includes(query)) return true;
  return doc.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(query) ||
      (line.product_name ?? "").toLowerCase().includes(query),
  );
}

/**
 * Computes consistent item count label and total quantity across Sales line collections.
 */
export function summarizeSalesLines<TLine>(
  lines: ReadonlyArray<TLine>,
  getQty: (line: TLine) => number,
): { itemLabel: string; totalQty: number } {
  const totalQty = lines.reduce((sum, line) => sum + getQty(line), 0);
  const itemLabel = lines.length === 1 ? "1 item" : `${lines.length} items`;
  return { itemLabel, totalQty };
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

export interface SalesDocumentPartySource {
  customer_name?: string | null;
  customer_location_name?: string | null;
  customer_pic_name?: string | null;
  customer_avatar_data_url?: string | null;
  created_by_name?: string | null;
  created_by_avatar_data_url?: string | null;
  created_at?: string | null;
}

/**
 * Builds consistent Creator cell fields (avatar, full name, creation timestamp, tooltip)
 * for ErpDocumentTableList across Quotations, Sales Orders, Invoices, and Credit Notes.
 */
export function buildSalesCreatorRowFields({
  createdByName,
  createdByAvatarDataUrl,
  createdAt,
  fallbackName = "Staff",
}: {
  createdByName?: string | null;
  createdByAvatarDataUrl?: string | null;
  createdAt?: string | null;
  fallbackName?: string;
}) {
  const creatorName = createdByName?.trim() || fallbackName;
  const createdLabel = createdAt ? formatDateTimeId(createdAt) : null;

  return {
    creatorName,
    creatorTitle: createdLabel ? `${creatorName} · ${createdLabel}` : creatorName,
    creatorAvatarSrc: createdByAvatarDataUrl ?? null,
    creatorSubtext: createdLabel ?? undefined,
  };
}

/**
 * Combines Customer party cell fields and Creator cell fields for Sales document list rows.
 */
export function buildSalesDocumentPartyFields(
  doc: SalesDocumentPartySource,
  options?: { secondaryLabel?: string | null; creatorFallbackName?: string },
) {
  return {
    ...buildSalesCustomerPartyRowFields({
      customerName: doc.customer_name,
      customerLocationName: doc.customer_location_name,
      customerPicName: doc.customer_pic_name,
      customerAvatarDataUrl: doc.customer_avatar_data_url,
      secondaryLabel: options?.secondaryLabel,
    }),
    ...buildSalesCreatorRowFields({
      createdByName: doc.created_by_name,
      createdByAvatarDataUrl: doc.created_by_avatar_data_url,
      createdAt: doc.created_at,
      fallbackName: options?.creatorFallbackName,
    }),
  };
}

export {
  computeDocumentCardAmounts as computeSalesCardAmounts,
  formatDocumentBreakdownLabel as formatSalesBreakdownLabel,
};
