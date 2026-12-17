import type { ApBillDto, JournalEntryDto } from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel } from "@/lib/workspace/formatters";

const BILL_TONE_OVERRIDES = {
  APPROVED: "lavender",
  VERIFIED: "sky",
  PENDING_VERIFICATION: "warning",
  DRAFT: "neutral",
} as const;

export function resolveBillStatusTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, BILL_TONE_OVERRIDES);
}

export const BILL_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  PAID: resolveBillStatusTone("PAID"),
  PARTIALLY_PAID: resolveBillStatusTone("PARTIALLY_PAID"),
  APPROVED: resolveBillStatusTone("APPROVED"),
  VERIFIED: resolveBillStatusTone("VERIFIED"),
  PENDING_VERIFICATION: resolveBillStatusTone("PENDING_VERIFICATION"),
  PENDING_APPROVAL: resolveBillStatusTone("PENDING_APPROVAL"),
  DRAFT: resolveBillStatusTone("DRAFT"),
  CANCELLED: resolveBillStatusTone("CANCELLED"),
  REJECTED: resolveBillStatusTone("REJECTED"),
};

const RECONCILIATION_TONE_OVERRIDES = {
  RECONCILED: "mint",
  IN_PROGRESS: "warning",
  PENDING_APPROVAL: "sky",
  PENDING_ADJUSTMENT_APPROVAL: "sky",
} as const;

export function resolveReconciliationStatusTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, RECONCILIATION_TONE_OVERRIDES, "surface");
}

export const RECONCILIATION_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  RECONCILED: resolveReconciliationStatusTone("RECONCILED"),
  IN_PROGRESS: resolveReconciliationStatusTone("IN_PROGRESS"),
  DRAFT: resolveReconciliationStatusTone("DRAFT"),
  PENDING_APPROVAL: resolveReconciliationStatusTone("PENDING_APPROVAL"),
  PENDING_ADJUSTMENT_APPROVAL: resolveReconciliationStatusTone("PENDING_ADJUSTMENT_APPROVAL"),
  CANCELLED: resolveReconciliationStatusTone("CANCELLED"),
};

const PERIOD_TONE_OVERRIDES = {
  OPEN: "mint",
  REOPENED_48H: "warning",
  LOCKED: "surface",
  PENDING_LOCK: "sky",
  PENDING_REOPEN: "lavender",
  PENDING_COMPLIANCE_CLEARANCE: "warning",
  REOPEN_REJECTED_BY_COMPLIANCE: "danger",
} as const;

export function resolvePeriodStatusTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, PERIOD_TONE_OVERRIDES, "surface");
}

export const PERIOD_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  OPEN: resolvePeriodStatusTone("OPEN"),
  REOPENED_48H: resolvePeriodStatusTone("REOPENED_48H"),
  LOCKED: resolvePeriodStatusTone("LOCKED"),
  PENDING_LOCK: resolvePeriodStatusTone("PENDING_LOCK"),
  PENDING_REOPEN: resolvePeriodStatusTone("PENDING_REOPEN"),
  PENDING_COMPLIANCE_CLEARANCE: resolvePeriodStatusTone("PENDING_COMPLIANCE_CLEARANCE"),
  REOPEN_REJECTED_BY_COMPLIANCE: resolvePeriodStatusTone("REOPEN_REJECTED_BY_COMPLIANCE"),
};

const CLAIM_TONE_OVERRIDES = {
  OPEN: "danger",
  PARTIALLY_SETTLED: "warning",
  FULLY_SETTLED: "mint",
  WRITTEN_OFF: "surface",
} as const;

export function resolveClaimStatusTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, CLAIM_TONE_OVERRIDES, "surface");
}

export const CLAIM_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  OPEN: resolveClaimStatusTone("OPEN"),
  PARTIALLY_SETTLED: resolveClaimStatusTone("PARTIALLY_SETTLED"),
  FULLY_SETTLED: resolveClaimStatusTone("FULLY_SETTLED"),
  WRITTEN_OFF: resolveClaimStatusTone("WRITTEN_OFF"),
};

const TAX_AMENDMENT_TONE_OVERRIDES = {
  AMENDMENT_FILED: "mint",
  EXPORTED_DRAFT: "sky",
  TAX_RETROACTIVE_AMENDMENT_REQUIRED: "warning",
} as const;

export function resolveTaxAmendmentTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, TAX_AMENDMENT_TONE_OVERRIDES, "surface");
}

export const TAX_AMENDMENT_TONES: Record<string, ErpStatusBadgeTone> = {
  AMENDMENT_FILED: resolveTaxAmendmentTone("AMENDMENT_FILED"),
  EXPORTED_DRAFT: resolveTaxAmendmentTone("EXPORTED_DRAFT"),
  TAX_RETROACTIVE_AMENDMENT_REQUIRED: resolveTaxAmendmentTone(
    "TAX_RETROACTIVE_AMENDMENT_REQUIRED",
  ),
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

const JOURNAL_SOURCE_TONE_OVERRIDES = {
  MANUAL: "lavender",
  REVERSAL: "warning",
  OPENING_BALANCE: "mint",
} as const;

export function resolveJournalSourceTone(sourceType: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(sourceType, JOURNAL_SOURCE_TONE_OVERRIDES, "surface");
}

export const JOURNAL_SOURCE_TONES: Record<string, ErpStatusBadgeTone> = {
  MANUAL: resolveJournalSourceTone("MANUAL"),
  REVERSAL: resolveJournalSourceTone("REVERSAL"),
  OPENING_BALANCE: resolveJournalSourceTone("OPENING_BALANCE"),
  GRN: resolveJournalSourceTone("GRN"),
  SALES_DO: resolveJournalSourceTone("SALES_DO"),
  SALES_INVOICE: resolveJournalSourceTone("SALES_INVOICE"),
  AR_RECEIPT: resolveJournalSourceTone("AR_RECEIPT"),
  AP_BILL_VERIFY: resolveJournalSourceTone("AP_BILL_VERIFY"),
  AP_PAYMENT: resolveJournalSourceTone("AP_PAYMENT"),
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
