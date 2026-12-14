import type { SalesQuotationDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import type { PrintStatusTone } from "@/components/erp/shared/print/ErpPrintDocumentPrimitives";
import {
  buildDocumentMailtoUrl,
  buildDocumentShareSummaryText,
} from "@/components/erp/shared/documents/documentShareUtils";
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";
import { resolveQuotationDisplayStatus } from "./quotationsWorkspaceUtils";

const SHAREABLE_QUOTATION_STATUSES = new Set(["DRAFT", "SENT", "ACCEPTED"]);

const QUOTATION_STATUS_TONES: Record<string, PrintStatusTone> = {
  ACCEPTED: "emerald",
  CONVERTED: "emerald",
  SENT: "indigo",
  EXPIRED: "amber",
  REJECTED: "rose",
};

export function isQuotationShareable(status: string): boolean {
  return SHAREABLE_QUOTATION_STATUSES.has(status);
}

export function resolveQuotationWatermark(status: string): string | null {
  switch (status) {
    case "DRAFT":
      return "DRAFT";
    case "REJECTED":
      return "REJECTED";
    case "EXPIRED":
      return "EXPIRED";
    default:
      return null;
  }
}

export function resolveQuotationStatusTone(status: string): PrintStatusTone {
  return QUOTATION_STATUS_TONES[status] ?? "zinc";
}

export function buildQuotationSummaryText(
  quotation: SalesQuotationDto,
  tenantName?: string | null,
): string {
  const sender = [tenantName, quotation.branch_name].filter(Boolean).join(" - ") || "JapraERP";

  return buildDocumentShareSummaryText({
    greetingName: quotation.customer_name ?? "Customer",
    introLine: `Please find the official Sales Quotation from ${sender}:`,
    metadataLines: [
      `Quotation No: ${quotation.quotation_number}`,
      `Status: ${formatEnumLabel(resolveQuotationDisplayStatus(quotation))}`,
      quotation.valid_until ? `Valid Until: ${formatDateId(quotation.valid_until)}` : null,
    ],
    lineSummaries: quotation.lines.map(
      (line, idx) =>
        `${idx + 1}. ${line.product_name ?? line.sku ?? "Item"} (${line.qty} ${line.uom_name}) - ${formatIdr(line.line_total)}`,
    ),
    totalLabel: "Quoted Total",
    totalAmount: quotation.total_amount,
    notes: quotation.notes,
    closingLine: "Please confirm if you would like us to proceed with a Sales Order. Thank you.",
  });
}

export function buildQuotationMailtoShareUrl(
  email: string,
  quotation: SalesQuotationDto,
  tenantName?: string | null,
  customMessage?: string,
): string {
  const sender = tenantName || quotation.branch_name || "JapraERP";
  return buildDocumentMailtoUrl({
    email,
    subject: `Sales Quotation ${quotation.quotation_number} - ${sender}`,
    summary: buildQuotationSummaryText(quotation, tenantName),
    customMessage,
  });
}
