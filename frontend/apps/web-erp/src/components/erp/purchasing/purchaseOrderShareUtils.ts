import type { PurchaseOrderDto } from "@japra/api-contract";
import {
  buildDocumentMailtoUrl,
  buildDocumentShareSummaryText,
  buildDocumentWhatsappUrl,
  normalizeIndonesianPhoneForWhatsapp,
} from "@/components/erp/shared/documents/documentShareUtils";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

const APPROVED_PO_STATUSES = new Set([
  "APPROVED",
  "PARTIALLY_RECEIVED",
  "FULLY_RECEIVED",
  "CLOSED",
]);

export function isPurchaseOrderApproved(status: string): boolean {
  return APPROVED_PO_STATUSES.has(status);
}

export { normalizeIndonesianPhoneForWhatsapp };

export function buildPurchaseOrderSummaryText(
  po: PurchaseOrderDto,
  tenantName?: string | null,
): string {
  const sender = [tenantName, po.branch_name].filter(Boolean).join(" - ") || "JapraERP";

  return buildDocumentShareSummaryText({
    greetingName: po.supplier_name ?? "Supplier",
    introLine: `Please find the official Purchase Order from ${sender}:`,
    metadataLines: [
      `PO Number: ${po.po_number}`,
      `Status: ${formatEnumLabel(po.status)}`,
      po.expected_delivery_date
        ? `Target Delivery: ${formatDateId(po.expected_delivery_date)}`
        : null,
    ],
    lineSummaries: po.lines.map(
      (line, idx) =>
        `${idx + 1}. ${line.product_name ?? line.sku ?? "Item"} (${line.ordered_qty} ${line.uom_name}) - ${formatIdr(line.line_total)}`,
    ),
    totalLabel: "PO Total",
    totalAmount: po.total_amount,
    notes: po.notes,
    closingLine: "Please confirm receipt and delivery schedule. Thank you.",
  });
}

export function buildWhatsappShareUrl(
  phoneNumber: string | null | undefined,
  po: PurchaseOrderDto,
  tenantName?: string | null,
): string | null {
  return buildDocumentWhatsappUrl(phoneNumber, buildPurchaseOrderSummaryText(po, tenantName));
}

export function buildMailtoShareUrl(
  email: string,
  po: PurchaseOrderDto,
  tenantName?: string | null,
  customMessage?: string,
): string {
  const sender = tenantName || po.branch_name || "JapraERP";
  return buildDocumentMailtoUrl({
    email,
    subject: `Purchase Order ${po.po_number} - ${sender}`,
    summary: buildPurchaseOrderSummaryText(po, tenantName),
    customMessage,
  });
}
