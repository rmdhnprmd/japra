import type { PurchaseOrderDto } from "@japra/api-contract";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

const APPROVED_PO_STATUSES = new Set([
  "APPROVED",
  "PARTIALLY_RECEIVED",
  "FULLY_RECEIVED",
  "CLOSED",
]);

export function isPurchaseOrderApproved(status: string): boolean {
  return APPROVED_PO_STATUSES.has(status);
}

/**
 * Normalizes Indonesian phone input (08..., +62..., 62...) into WhatsApp wa.me numeric format.
 */
export function normalizeIndonesianPhoneForWhatsapp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D+/g, "");
  if (digits.length < 8) return null;

  if (digits.startsWith("62")) {
    return digits;
  }
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  return `62${digits}`;
}

export function buildPurchaseOrderSummaryText(
  po: PurchaseOrderDto,
  tenantName?: string | null,
): string {
  const sender = [tenantName, po.branch_name].filter(Boolean).join(" - ") || "JapraERP";
  const lineSummaries = po.lines.map(
    (line, idx) =>
      `${idx + 1}. ${line.product_name ?? line.sku ?? "Item"} (${line.ordered_qty} ${line.uom_name}) - ${formatIdr(line.line_total)}`,
  );

  const parts = [
    `Hello ${po.supplier_name ?? "Supplier"},`,
    `Please find the official Purchase Order from ${sender}:`,
    "",
    `PO Number: ${po.po_number}`,
    `Status: ${po.status}`,
    po.expected_delivery_date
      ? `Target Delivery: ${formatDateId(po.expected_delivery_date)}`
      : null,
    "",
    "Line Items:",
    ...lineSummaries,
    "",
    `PO Total: ${formatIdr(po.total_amount)}`,
    po.notes ? `Notes: ${po.notes}` : null,
    "",
    "Please confirm receipt and delivery schedule. Thank you.",
  ].filter((part): part is string => part !== null);

  return parts.join("\n");
}

export function buildWhatsappShareUrl(
  phoneNumber: string | null | undefined,
  po: PurchaseOrderDto,
  tenantName?: string | null,
): string | null {
  const normalized = normalizeIndonesianPhoneForWhatsapp(phoneNumber);
  if (!normalized) return null;

  const text = buildPurchaseOrderSummaryText(po, tenantName);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function buildMailtoShareUrl(
  email: string,
  po: PurchaseOrderDto,
  tenantName?: string | null,
  customMessage?: string,
): string {
  const sender = tenantName || po.branch_name || "JapraERP";
  const subject = `Purchase Order ${po.po_number} - ${sender}`;
  const summary = buildPurchaseOrderSummaryText(po, tenantName);
  const body = customMessage?.trim()
    ? `${customMessage.trim()}\n\n${summary}`
    : summary;

  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
