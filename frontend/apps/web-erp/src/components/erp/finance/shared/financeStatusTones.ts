import type { ApBillDto, JournalEntryDto } from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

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

export const JOURNAL_SOURCE_TONES: Record<string, ErpStatusBadgeTone> = {
  MANUAL: "lavender",
  REVERSAL: "warning",
  OPENING_BALANCE: "mint",
  GRN: "surface",
  SALES_DO: "surface",
  SALES_INVOICE: "surface",
  AR_RECEIPT: "surface",
  AP_BILL_VERIFY: "surface",
  AP_PAYMENT: "surface",
};

export function getJournalStatusMeta(
  entry: Pick<JournalEntryDto, "is_reversed" | "source_type" | "status">,
): {
  tone: ErpStatusBadgeTone;
  label: string;
} {
  if (entry.is_reversed) {
    return { tone: "surface", label: "Reversed" };
  }
  if (entry.source_type === "REVERSAL") {
    return { tone: "warning", label: "Contra Reversal" };
  }
  return { tone: "mint", label: formatEnumLabel(entry.status) };
}
