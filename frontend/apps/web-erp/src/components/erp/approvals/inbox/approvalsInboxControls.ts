import type {
  ApprovalDateRangePreset,
  ApprovalItemDto,
  ApprovalsIndexResponseDto,
  ApprovalSortDir,
  ApprovalSortKey,
  ApprovalTabKey,
} from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import type { ErpButtonTabItem } from "@/components/erp/shared/navigation/ErpTabBar";

export type ApprovalInboxFilterKey =
  | "ALL"
  | "OVERDUE"
  | "BULK_ELIGIBLE"
  | "TIER_1"
  | "TIER_2"
  | "PENDING"
  | "ESCALATED"
  | "REQUEST_CHANGES"
  | "APPROVED"
  | "REJECTED";

export const QUEUE_FILTER_OPTIONS: ReadonlyArray<StatusLabelOption<ApprovalInboxFilterKey>> = [
  { key: "ALL", label: "All" },
  { key: "OVERDUE", label: "Overdue" },
  { key: "BULK_ELIGIBLE", label: "Bulk Eligible" },
  { key: "TIER_1", label: "Tier 1" },
  { key: "TIER_2", label: "Tier 2" },
];

export const STATUS_FILTER_OPTIONS: ReadonlyArray<StatusLabelOption<ApprovalInboxFilterKey>> = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "ESCALATED", label: "Escalated" },
  { key: "REQUEST_CHANGES", label: "Changes Requested" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
];

export const STATUS_FILTER_TABS = new Set<ApprovalTabKey>(["my_submissions", "history"]);

export function parseApprovalTabParam(
  rawTab: string | null,
  fallback: ApprovalTabKey,
  allowedKeys: ReadonlySet<ApprovalTabKey>,
): ApprovalTabKey {
  if (rawTab && allowedKeys.has(rawTab as ApprovalTabKey)) {
    return rawTab as ApprovalTabKey;
  }
  return fallback;
}

export function resolveAllowedApprovalTabs(params: {
  isTa: boolean;
  isDeputy: boolean;
  hasPayrollFinalGrant: boolean;
  canViewBranchQueue: boolean;
}): Set<ApprovalTabKey> {
  return new Set<ApprovalTabKey>([
    ...(params.isTa || params.isDeputy ? (["needs_my_decision"] as const) : []),
    ...(params.isTa || params.hasPayrollFinalGrant ? (["payroll_final"] as const) : []),
    ...(params.canViewBranchQueue ? (["pending", "escalated"] as const) : []),
    "my_submissions",
    "history",
  ]);
}

export function buildApprovalListFilter(params: {
  filterOptions: ReadonlyArray<StatusLabelOption<ApprovalInboxFilterKey>>;
  filterCounts: Record<string, number> | undefined;
  search: string;
  setSearch: (next: string) => void;
  activeStatusFilter: ApprovalInboxFilterKey;
  setStatusFilter: (next: ApprovalInboxFilterKey) => void;
  items: ApprovalItemDto[];
  activeDatePreset: ApprovalDateRangePreset;
}) {
  const statusTabs: ErpButtonTabItem<ApprovalInboxFilterKey>[] = params.filterOptions.map(
    (option) => ({
      key: option.key,
      label: option.label,
      count: params.filterCounts ? (params.filterCounts[option.key] ?? 0) : undefined,
    }),
  );

  return {
    search: params.search,
    setSearch: params.setSearch,
    statusFilter: params.activeStatusFilter,
    setStatusFilter: params.setStatusFilter,
    statusTabs,
    filteredItems: params.items,
    isFiltered:
      params.activeStatusFilter !== "ALL" ||
      Boolean(params.search.trim()) ||
      params.activeDatePreset !== "ALL",
  };
}

export function buildApprovalInboxTabs(params: {
  data: ApprovalsIndexResponseDto | null;
  isTa: boolean;
  isDeputy: boolean;
  isApprover: boolean;
  canViewBranchQueue: boolean;
}): Array<{ key: ApprovalTabKey; label: string; count?: number; visible: boolean }> {
  const { data, isTa, isDeputy, isApprover, canViewBranchQueue } = params;
  return [
    { key: "needs_my_decision", label: "Needs my decision", count: data?.counts.needs_my_decision, visible: isTa || isDeputy },
    { key: "payroll_final", label: "Payroll final", count: data?.counts.payroll_final, visible: isTa || Boolean(data?.can_access_payroll_final) },
    { key: "pending", label: "Pending (Branch)", count: data?.counts.pending, visible: canViewBranchQueue },
    { key: "escalated", label: "Escalated", count: data?.counts.escalated, visible: canViewBranchQueue },
    { key: "my_submissions", label: isApprover ? "My Submissions" : "Active", count: data?.counts.my_submissions, visible: true },
    { key: "history", label: "History", visible: true },
  ];
}

export interface ApprovalSortState {
  sort: ApprovalSortKey;
  dir: ApprovalSortDir;
}

export const APPROVAL_DATE_PRESET_OPTIONS: ReadonlyArray<{
  value: ApprovalDateRangePreset;
  label: string;
}> = [
  { value: "ALL", label: "All dates" },
  { value: "7D", label: "Last 7 days" },
  { value: "30D", label: "Last 30 days" },
  { value: "THIS_MONTH", label: "This month" },
];

export function isApprovalDateFilterTab(tab: ApprovalTabKey): boolean {
  return tab === "history";
}

export function resolveApprovalDefaultSort(tab: ApprovalTabKey): ApprovalSortState {
  if (tab === "history" || tab === "my_submissions") {
    return { sort: "date", dir: "desc" };
  }
  return { sort: "sla", dir: "asc" };
}

const DESC_DEFAULT_SORT_KEYS = new Set<ApprovalSortKey>(["amount", "date"]);

export function resolveNextApprovalSort(
  current: ApprovalSortState,
  column: ApprovalSortKey,
): ApprovalSortState {
  if (current.sort === column) {
    return {
      sort: column,
      dir: current.dir === "asc" ? "desc" : "asc",
    };
  }

  return {
    sort: column,
    dir: DESC_DEFAULT_SORT_KEYS.has(column) ? "desc" : "asc",
  };
}

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function resolveApprovalDateRange(
  preset: ApprovalDateRangePreset,
  now: Date = new Date(),
): { date_from?: string; date_to?: string } {
  if (preset === "ALL") {
    return {};
  }

  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = new Date(end);

  if (preset === "7D") {
    start.setDate(end.getDate() - 6);
  } else if (preset === "30D") {
    start.setDate(end.getDate() - 29);
  } else if (preset === "THIS_MONTH") {
    start = new Date(end.getFullYear(), end.getMonth(), 1);
  }

  return {
    date_from: formatLocalIsoDate(start),
    date_to: formatLocalIsoDate(end),
  };
}
