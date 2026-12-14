export { formatDocumentUserWithRole as formatPoUserWithRole } from "@/components/erp/shared/print/documentBrandUtils";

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
