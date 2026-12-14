import type {
  SalesQuotationDetailDto,
  SalesQuotationStatus,
} from "@japra/api-contract";
import type { ErpDocumentAuditEntry } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

export function resolveQuotationStatusTone(
  status: SalesQuotationStatus,
): ErpStatusBadgeTone {
  switch (status) {
    case "ACCEPTED":
    case "CONVERTED":
      return "mint";
    case "SENT":
      return "sky";
    case "REJECTED":
      return "danger";
    case "EXPIRED":
      return "warning";
    default:
      return "neutral";
  }
}

export function getTotalQuotationLineQty(quotation: SalesQuotationDetailDto): number {
  return quotation.lines.reduce((sum, line) => sum + line.qty, 0);
}

export function buildQuotationAuditEntries(
  quotation: SalesQuotationDetailDto,
): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: quotation.created_by_name ?? "Sales Staff",
      timestamp: quotation.created_at,
    },
    ...(quotation.sent_at
      ? [{ label: "Sent to Customer", actor: "Sales", timestamp: quotation.sent_at }]
      : []),
    ...(quotation.last_emailed_at
      ? [
          {
            label: "Last Emailed",
            actor: quotation.last_emailed_to ?? "Customer",
            timestamp: quotation.last_emailed_at,
          },
        ]
      : []),
    ...(quotation.last_whatsapp_sent_at
      ? [
          {
            label: "Last WhatsApp",
            actor: quotation.last_whatsapp_sent_to ?? "Customer",
            timestamp: quotation.last_whatsapp_sent_at,
          },
        ]
      : []),
  ];
}
