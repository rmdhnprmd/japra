import type { ApBillDto } from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

export const BILL_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  PAID: "mint",
  PARTIALLY_PAID: "sky",
  APPROVED: "lavender",
  VERIFIED: "sky",
  PENDING_VERIFICATION: "warning",
  PENDING_APPROVAL: "warning",
  DRAFT: "neutral",
  CANCELLED: "danger",
  REJECTED: "danger",
};

export const RECONCILIATION_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  RECONCILED: "mint",
  IN_PROGRESS: "warning",
  DRAFT: "warning",
  PENDING_APPROVAL: "sky",
  PENDING_ADJUSTMENT_APPROVAL: "sky",
  CANCELLED: "danger",
};

export const PERIOD_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  OPEN: "mint",
  REOPENED_48H: "warning",
  LOCKED: "surface",
  PENDING_LOCK: "sky",
  PENDING_REOPEN: "lavender",
  PENDING_COMPLIANCE_CLEARANCE: "warning",
  REOPEN_REJECTED_BY_COMPLIANCE: "danger",
};

export const CLAIM_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  OPEN: "danger",
  PARTIALLY_SETTLED: "warning",
  FULLY_SETTLED: "mint",
  WRITTEN_OFF: "surface",
};

export const TAX_AMENDMENT_TONES: Record<string, ErpStatusBadgeTone> = {
  AMENDMENT_FILED: "mint",
  EXPORTED_DRAFT: "sky",
  TAX_RETROACTIVE_AMENDMENT_REQUIRED: "warning",
};

export function getApBillMatchMeta(bill: Pick<ApBillDto, "status" | "three_way_match">): {
  tone: ErpStatusBadgeTone;
  label: string;
} {
  if (!bill.three_way_match.is_po_linked) {
    return { tone: "neutral", label: "Direct / Non-PO" };
  }
  if (!bill.three_way_match.matched) {
    return { tone: "danger", label: "Mismatch" };
  }
  if (bill.status === "DRAFT" || bill.status === "PENDING_VERIFICATION") {
    return { tone: "sky", label: "Ready for 3-Way Match" };
  }
  return { tone: "mint", label: "3-Way Matched" };
}
