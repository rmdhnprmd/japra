import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

const DEFAULT_STATUS_TONES: Readonly<Record<string, ErpStatusBadgeTone>> = {
  // Positive / completed / live states
  ACTIVE: "mint",
  APPROVED: "mint",
  COMPLETED: "mint",
  CONFIRMED: "mint",
  DELIVERED: "mint",
  FULFILLED: "mint",
  ISSUED: "mint",
  OK: "mint",
  PAID: "mint",
  PASSED: "mint",
  PASS: "mint",
  POSTED: "mint",
  PRESENT: "mint",
  RECEIVED: "mint",
  RESOLVED: "mint",
  SETTLED: "mint",
  VERIFIED: "mint",

  // In-flight / informational / partial states
  IN_PROGRESS: "sky",
  IN_TRANSIT: "sky",
  INVOICED: "sky",
  OPEN: "sky",
  PARTIAL: "sky",
  PARTIALLY_PAID: "sky",
  PARTIALLY_RECEIVED: "sky",
  PROCESSING: "sky",
  RELEASED: "sky",
  SENT: "sky",
  SHIPPED: "sky",
  SUBMITTED: "sky",

  // Pending / needs attention / warning states
  AWAITING_APPROVAL: "warning",
  DISPATCHED: "warning",
  DRAFT: "warning",
  EXPIRING_SOON: "warning",
  HOLD: "warning",
  LATE: "warning",
  MAINTENANCE: "warning",
  ON_HOLD: "warning",
  PENDING: "warning",
  PENDING_APPROVAL: "warning",
  QUOTED: "warning",
  REQUEST_CHANGES: "warning",
  WARNING: "warning",

  // Special / scheduled / milestone
  MILESTONE_BILLED: "lavender",
  SCHEDULED: "lavender",
  TIMESHEET_SUBMITTED: "lavender",

  // Danger / failure / void states
  BLOCKED: "danger",
  BREACHED: "danger",
  CANCELLED: "danger",
  CRITICAL: "danger",
  DEPLETED: "danger",
  DISPOSED: "danger",
  EXPIRED: "danger",
  FAILED: "danger",
  OVERDUE: "danger",
  QUARANTINE: "danger",
  REJECTED: "danger",
  SUSPENDED: "danger",
  VOID: "danger",
  VOIDED: "danger",
  WRITTEN_OFF: "danger",

  // Neutral / archived states
  ARCHIVED: "neutral",
  CLOSED: "neutral",
  DISABLED: "neutral",
  INACTIVE: "neutral",
  RETIRED: "neutral",
  REVERSED: "neutral",
};

/**
 * Resolves a standard `ErpStatusBadgeTone` from an ERP status code, with optional domain overrides.
 */
export function resolveErpStatusTone(
  status: string | null | undefined,
  overrides?: Readonly<Record<string, ErpStatusBadgeTone>>,
  fallback: ErpStatusBadgeTone = "neutral",
): ErpStatusBadgeTone {
  if (!status) return fallback;
  const key = status.toUpperCase();
  return overrides?.[key] ?? DEFAULT_STATUS_TONES[key] ?? fallback;
}
