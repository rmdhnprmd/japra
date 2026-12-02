import type { PrintStatusTone } from "@/components/erp/shared/print/ErpPrintDocumentPrimitives";

export { formatDocumentUserWithRole as formatPoUserWithRole } from "@/components/erp/shared/print/documentBrandUtils";

const PO_STATUS_TONES: Record<string, PrintStatusTone> = {
  APPROVED: "emerald",
  COMPLETED: "emerald",
  PARTIAL_RECEIVED: "emerald",
  PENDING_APPROVAL: "amber",
  CANCELLED: "rose",
};

export function resolvePoWatermark(status: string): string | null {
  switch (status) {
    case "DRAFT":
      return "DRAFT";
    case "PENDING_APPROVAL":
      return "PENDING APPROVAL";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return null;
  }
}

export function resolvePoStatusTone(status: string): PrintStatusTone {
  return PO_STATUS_TONES[status] ?? "zinc";
}
