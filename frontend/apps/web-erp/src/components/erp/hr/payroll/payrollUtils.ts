import type {
  PayrollBatchDto,
  PayrollBatchScope,
  PayrollBatchStatus,
} from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export type PayrollFilterTab = "ALL" | "ACTION_REQUIRED" | "IN_REVIEW" | "DISBURSED";

export interface PayrollRoleCapabilities {
  can_draft: boolean;
  can_verify: boolean;
  can_disburse: boolean;
}

export interface PayrollSummaryMetrics {
  totalNet: number;
  disbursedNet: number;
  pendingNet: number;
  totalGross: number;
  totalPph21: number;
  totalBpjsEmployee: number;
  totalBpjsEmployer: number;
  totalShortageDeduction: number;
  totalBatches: number;
  visibleBatches: number;
  redactedBatches: number;
  totalRecipients: number;
  actionRequiredCount: number;
  failedDisbursementCount: number;
  inReviewCount: number;
  disbursedCount: number;
}

export interface PayrollPeriodGroup {
  period: string;
  label: string;
  batches: PayrollBatchDto[];
  visibleNetTotal: number;
  allRedacted: boolean;
}

export interface BatchActionState {
  canSubmit: boolean;
  canVerify: boolean;
  canReviewApproval: boolean;
  canDisburse: boolean;
  canRetry: boolean;
  needsAction: boolean;
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

/**
 * Formats a `YYYY-MM` payroll period into a human-readable month and year label
 * (e.g. "2026-12" -> "December 2026"), falling back to the raw input if malformed.
 */
export function formatPayrollPeriod(ym: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) return ym;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return ym;
  }
  const date = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

const PAYROLL_STATUS_TONES: Record<PayrollBatchStatus, ErpStatusBadgeTone> = {
  DRAFT: "surface",
  SUBMITTED: "sky",
  VERIFIED: "lavender",
  VERIFIED_BY_ACCOUNTANT: "lavender",
  PENDING_APPROVAL: "lavender",
  AWAITING_AUDITOR_SIGN_OFF: "warning",
  APPROVED_FOR_DISBURSEMENT: "sky",
  PARTIALLY_FAILED_DISBURSEMENT: "danger",
  DISBURSED: "mint",
  REJECTED: "danger",
  REJECTED_BY_AUDITOR: "danger",
};

export function getPayrollStatusMeta(status: PayrollBatchStatus): {
  label: string;
  tone: ErpStatusBadgeTone;
} {
  return {
    label: formatEnumLabel(status),
    tone: PAYROLL_STATUS_TONES[status] ?? "neutral",
  };
}

const PAYROLL_SCOPE_META: Record<
  PayrollBatchScope,
  { label: string; tone: ErpStatusBadgeTone }
> = {
  REGULAR_STAFF: { label: "Regular Staff", tone: "surface" },
  EXECUTIVE_OFFICER: { label: "Executive", tone: "lavender" },
  OWNER_PAYROLL: { label: "Owner / Director", tone: "peach" },
};

export function getPayrollScopeMeta(scope: PayrollBatchScope): {
  label: string;
  tone: ErpStatusBadgeTone;
} {
  return PAYROLL_SCOPE_META[scope] ?? { label: formatEnumLabel(scope), tone: "surface" };
}

export function getBatchActionState(
  batch: PayrollBatchDto,
  meta: PayrollRoleCapabilities,
): BatchActionState {
  const canSubmit = meta.can_draft && (batch.status === "DRAFT" || batch.status === "REJECTED");
  const canVerify =
    meta.can_verify &&
    batch.batch_scope === "REGULAR_STAFF" &&
    (batch.status === "DRAFT" || batch.status === "SUBMITTED");
  const canReviewApproval =
    batch.status === "VERIFIED" ||
    batch.status === "VERIFIED_BY_ACCOUNTANT" ||
    batch.status === "PENDING_APPROVAL";
  const canDisburse = meta.can_disburse && batch.status === "APPROVED_FOR_DISBURSEMENT";
  const canRetry = meta.can_disburse && batch.status === "PARTIALLY_FAILED_DISBURSEMENT";
  const needsAction =
    canSubmit ||
    canVerify ||
    canDisburse ||
    canRetry ||
    batch.status === "PARTIALLY_FAILED_DISBURSEMENT" ||
    batch.status === "AWAITING_AUDITOR_SIGN_OFF";

  return {
    canSubmit,
    canVerify,
    canReviewApproval,
    canDisburse,
    canRetry,
    needsAction,
  };
}

function isInReviewBatch(batch: PayrollBatchDto): boolean {
  return (
    batch.status === "SUBMITTED" ||
    batch.status === "VERIFIED" ||
    batch.status === "VERIFIED_BY_ACCOUNTANT" ||
    batch.status === "PENDING_APPROVAL" ||
    batch.status === "AWAITING_AUDITOR_SIGN_OFF"
  );
}

/**
 * Aggregates visible (non-redacted) payroll totals and workflow counts across batches.
 */
export function summarizePayrollBatches(
  batches: PayrollBatchDto[],
  meta: PayrollRoleCapabilities,
): PayrollSummaryMetrics {
  let totalNet = 0;
  let disbursedNet = 0;
  let pendingNet = 0;
  let totalGross = 0;
  let totalPph21 = 0;
  let totalBpjsEmployee = 0;
  let totalBpjsEmployer = 0;
  let totalShortageDeduction = 0;
  let visibleBatches = 0;
  let redactedBatches = 0;
  let totalRecipients = 0;
  let actionRequiredCount = 0;
  let failedDisbursementCount = 0;
  let inReviewCount = 0;
  let disbursedCount = 0;

  for (const batch of batches) {
    totalRecipients += batch.recipient_count;

    if (batch.status === "DISBURSED") {
      disbursedCount += 1;
    }
    if (batch.status === "PARTIALLY_FAILED_DISBURSEMENT") {
      failedDisbursementCount += 1;
    }
    if (isInReviewBatch(batch)) {
      inReviewCount += 1;
    }
    if (getBatchActionState(batch, meta).needsAction) {
      actionRequiredCount += 1;
    }

    if (batch.redacted) {
      redactedBatches += 1;
      continue;
    }

    visibleBatches += 1;
    const net = batch.total_net_amount ?? 0;
    totalNet += net;
    if (batch.status === "DISBURSED") {
      disbursedNet += net;
    } else {
      pendingNet += net;
    }

    totalGross += batch.total_gross_amount ?? 0;
    totalPph21 += batch.total_pph21_amount ?? 0;
    totalBpjsEmployee += batch.total_bpjs_employee ?? 0;
    totalBpjsEmployer += batch.total_bpjs_employer ?? 0;
    totalShortageDeduction += batch.total_shortage_deduction ?? 0;
  }

  return {
    totalNet,
    disbursedNet,
    pendingNet,
    totalGross,
    totalPph21,
    totalBpjsEmployee,
    totalBpjsEmployer,
    totalShortageDeduction,
    totalBatches: batches.length,
    visibleBatches,
    redactedBatches,
    totalRecipients,
    actionRequiredCount,
    failedDisbursementCount,
    inReviewCount,
    disbursedCount,
  };
}

export function filterPayrollBatches(
  batches: PayrollBatchDto[],
  {
    tab,
    query,
    meta,
  }: {
    tab: PayrollFilterTab;
    query: string;
    meta: PayrollRoleCapabilities;
  },
): PayrollBatchDto[] {
  const normalizedQuery = query.trim().toLowerCase();

  return batches.filter((batch) => {
    if (tab === "ACTION_REQUIRED" && !getBatchActionState(batch, meta).needsAction) {
      return false;
    }
    if (tab === "IN_REVIEW" && !isInReviewBatch(batch)) {
      return false;
    }
    if (tab === "DISBURSED" && batch.status !== "DISBURSED") {
      return false;
    }

    if (!normalizedQuery) return true;

    const scopeLabel = getPayrollScopeMeta(batch.batch_scope).label.toLowerCase();
    const statusLabel = getPayrollStatusMeta(batch.status).label.toLowerCase();
    const periodLabel = formatPayrollPeriod(batch.period_year_month).toLowerCase();

    const matchesBatch =
      batch.batch_number.toLowerCase().includes(normalizedQuery) ||
      batch.period_year_month.toLowerCase().includes(normalizedQuery) ||
      periodLabel.includes(normalizedQuery) ||
      scopeLabel.includes(normalizedQuery) ||
      statusLabel.includes(normalizedQuery) ||
      (batch.branch_name ?? "").toLowerCase().includes(normalizedQuery) ||
      (batch.created_by_name ?? "").toLowerCase().includes(normalizedQuery);

    if (matchesBatch) return true;

    return batch.items.some(
      (item) =>
        (item.employee_name ?? "").toLowerCase().includes(normalizedQuery) ||
        (item.employee_code ?? "").toLowerCase().includes(normalizedQuery),
    );
  });
}

/**
 * Groups filtered batches by `period_year_month` sorted descending so each
 * payroll cycle reads as an organized ledger group.
 */
export function groupBatchesByPeriod(batches: PayrollBatchDto[]): PayrollPeriodGroup[] {
  const byPeriod = new Map<string, PayrollBatchDto[]>();

  for (const batch of batches) {
    const bucket = byPeriod.get(batch.period_year_month);
    if (bucket) {
      bucket.push(batch);
    } else {
      byPeriod.set(batch.period_year_month, [batch]);
    }
  }

  return Array.from(byPeriod.entries())
    .sort(([periodA], [periodB]) => periodB.localeCompare(periodA))
    .map(([period, groupBatches]) => {
      let visibleNetTotal = 0;
      let hasVisible = false;
      for (const batch of groupBatches) {
        if (!batch.redacted) {
          hasVisible = true;
          visibleNetTotal += batch.total_net_amount ?? 0;
        }
      }
      return {
        period,
        label: formatPayrollPeriod(period),
        batches: groupBatches,
        visibleNetTotal,
        allRedacted: !hasVisible,
      };
    });
}
