import type {
  AccountingPeriodDto,
  EmployeeShortageClaimDto,
  TaxAmendmentRecordDto,
} from "@japra/api-contract";
import { Download, Lock, Send } from "lucide-react";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import type { ErpSegmentedOption } from "@/components/erp/shared/forms/ErpSegmentedControl";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

export const PERIODS_CLAIMS_ROUTES = {
  createTaxAmendment: "/finance/periods/tax-amendments/create",
  periodDetail: (id: string) => `/finance/periods/${id}`,
  taxAmendmentDetail: (id: string) => `/finance/periods/tax-amendments/${id}`,
  shortageClaimDetail: (id: string) => `/finance/periods/shortage-claims/${id}`,
  taxAmendmentExport: (id: string) => `/api/finance/tax-amendments/${id}/export`,
} as const;

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export function formatClaimNumber(id: string): string {
  return `CLM-${id.slice(0, 8).toUpperCase()}`;
}

export function triggerTaxAmendmentCsvExport(recordId: string): void {
  const link = document.createElement("a");
  link.href = PERIODS_CLAIMS_ROUTES.taxAmendmentExport(recordId);
  link.download = "";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export type PeriodStatusFilter = "ALL" | "OPEN" | "LOCKED" | "ATTENTION";

export const PERIOD_STATUS_OPTIONS: ReadonlyArray<ErpSegmentedOption<PeriodStatusFilter>> = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "LOCKED", label: "Locked" },
  { value: "ATTENTION", label: "Attention" },
];

export type TaxStatusFilter = "ALL" | "PENDING" | "FILED";

export const TAX_STATUS_OPTIONS: ReadonlyArray<ErpSegmentedOption<TaxStatusFilter>> = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "FILED", label: "Filed" },
];

export type ClaimStatusFilter = "ALL" | "OPEN" | "SETTLED";

export const CLAIM_STATUS_OPTIONS: ReadonlyArray<ErpSegmentedOption<ClaimStatusFilter>> = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Unsettled" },
  { value: "SETTLED", label: "Settled" },
];

const OPEN_PERIOD_STATUSES = new Set(["OPEN", "REOPENED_48H"]);
const ATTENTION_PERIOD_STATUSES = new Set([
  "REOPENED_48H",
  "PENDING_COMPLIANCE_CLEARANCE",
  "REOPEN_REJECTED_BY_COMPLIANCE",
]);

export function filterPeriods(
  periods: ReadonlyArray<AccountingPeriodDto>,
  search: string,
  statusFilter: PeriodStatusFilter,
): AccountingPeriodDto[] {
  const q = search.trim().toLowerCase();
  return periods.filter((period) => {
    if (statusFilter === "OPEN" && !OPEN_PERIOD_STATUSES.has(period.status)) return false;
    if (statusFilter === "LOCKED" && period.status !== "LOCKED") return false;
    if (statusFilter === "ATTENTION" && !ATTENTION_PERIOD_STATUSES.has(period.status)) {
      return false;
    }
    if (!q) return true;
    const monthLabel = formatYearMonth(period.period_year_month).toLowerCase();
    return (
      period.period_year_month.toLowerCase().includes(q) ||
      monthLabel.includes(q) ||
      (period.branch_name ?? "").toLowerCase().includes(q)
    );
  });
}

export function filterTaxAmendments(
  records: ReadonlyArray<TaxAmendmentRecordDto>,
  search: string,
  statusFilter: TaxStatusFilter,
): TaxAmendmentRecordDto[] {
  const q = search.trim().toLowerCase();
  return records.filter((record) => {
    if (statusFilter === "FILED" && record.status !== "AMENDMENT_FILED") return false;
    if (statusFilter === "PENDING" && record.status === "AMENDMENT_FILED") return false;
    if (!q) return true;
    return (
      record.tax_type.toLowerCase().includes(q) ||
      record.original_period_ym.toLowerCase().includes(q) ||
      formatYearMonth(record.original_period_ym).toLowerCase().includes(q) ||
      (record.amended_period_ym ?? "").toLowerCase().includes(q) ||
      (record.branch_name ?? "").toLowerCase().includes(q) ||
      (record.bpe_number ?? "").toLowerCase().includes(q)
    );
  });
}

export function filterShortageClaims(
  claims: ReadonlyArray<EmployeeShortageClaimDto>,
  search: string,
  statusFilter: ClaimStatusFilter,
): EmployeeShortageClaimDto[] {
  const q = search.trim().toLowerCase();
  return claims.filter((claim) => {
    const isSettled = claim.status === "FULLY_SETTLED" || claim.status === "WRITTEN_OFF";
    if (statusFilter === "OPEN" && isSettled) return false;
    if (statusFilter === "SETTLED" && !isSettled) return false;
    if (!q) return true;
    return (
      formatClaimNumber(claim.id).toLowerCase().includes(q) ||
      (claim.employee_name ?? "").toLowerCase().includes(q) ||
      (claim.branch_name ?? "").toLowerCase().includes(q) ||
      claim.source_type.toLowerCase().includes(q)
    );
  });
}

export interface PeriodsClaimsSummary {
  totalPeriods: number;
  lockedPeriods: number;
  openPeriods: number;
  reopenedWindowCount: number;
  attentionPeriodsCount: number;
  totalTaxRecords: number;
  pendingTaxCount: number;
  totalTaxAmount: number;
  totalClaims: number;
  openClaimsCount: number;
  openClaimsRemaining: number;
}

export function computePeriodsClaimsSummary(
  periods: ReadonlyArray<AccountingPeriodDto>,
  taxRecords: ReadonlyArray<TaxAmendmentRecordDto>,
  claims: ReadonlyArray<EmployeeShortageClaimDto>,
): PeriodsClaimsSummary {
  let lockedPeriods = 0;
  let openPeriods = 0;
  let reopenedWindowCount = 0;
  let attentionPeriodsCount = 0;

  for (const p of periods) {
    if (p.status === "LOCKED") lockedPeriods += 1;
    if (OPEN_PERIOD_STATUSES.has(p.status)) openPeriods += 1;
    if (p.status === "REOPENED_48H") reopenedWindowCount += 1;
    if (ATTENTION_PERIOD_STATUSES.has(p.status)) attentionPeriodsCount += 1;
  }

  let pendingTaxCount = 0;
  let totalTaxAmount = 0;
  for (const r of taxRecords) {
    if (r.status !== "AMENDMENT_FILED") pendingTaxCount += 1;
    totalTaxAmount += r.tax_amount;
  }

  let openClaimsCount = 0;
  let openClaimsRemaining = 0;
  for (const c of claims) {
    if (c.status !== "FULLY_SETTLED" && c.status !== "WRITTEN_OFF") {
      openClaimsCount += 1;
      openClaimsRemaining += c.remaining_balance;
    }
  }

  return {
    totalPeriods: periods.length,
    lockedPeriods,
    openPeriods,
    reopenedWindowCount,
    attentionPeriodsCount,
    totalTaxRecords: taxRecords.length,
    pendingTaxCount,
    totalTaxAmount,
    totalClaims: claims.length,
    openClaimsCount,
    openClaimsRemaining,
  };
}

export function buildPeriodQuickActions({
  period,
  canDirectLock,
  canRequestLock,
  submitting,
  onLockPeriod,
  onRequestLock,
}: {
  period: AccountingPeriodDto;
  canDirectLock: boolean;
  canRequestLock: boolean;
  submitting: boolean;
  onLockPeriod: (periodId: string) => Promise<boolean>;
  onRequestLock: (periodId: string) => Promise<boolean>;
}): ErpRowActionItem[] {
  const isOpen = OPEN_PERIOD_STATUSES.has(period.status);
  const actions: ErpRowActionItem[] = [];

  if (isOpen && canDirectLock) {
    actions.push({
      id: "lock-period",
      label: "Lock Period (0-Override)",
      icon: Lock,
      tone: "accent",
      disabled: submitting,
      onSelect: () => {
        void onLockPeriod(period.id);
      },
    });
  }

  if (isOpen && canRequestLock) {
    actions.push({
      id: "request-lock",
      label: "Request TA Lock (0-Acc)",
      icon: Send,
      disabled: submitting,
      onSelect: () => {
        void onRequestLock(period.id);
      },
    });
  }

  return actions;
}

export function buildTaxAmendmentQuickActions(
  record: TaxAmendmentRecordDto,
): ErpRowActionItem[] {
  return [
    {
      id: "export-csv",
      label: "Export CSV",
      icon: Download,
      onSelect: () => triggerTaxAmendmentCsvExport(record.id),
    },
  ];
}
