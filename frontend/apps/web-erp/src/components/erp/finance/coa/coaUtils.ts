import type {
  CoaAccountDto,
  CoaAccountType,
  OpeningBalanceSubmissionDto,
} from "@japra/api-contract";
import type { ErpSegmentedOption } from "@/components/erp/shared/forms/ErpSegmentedControl";
import type { CoaStatusFilter } from "@/lib/workspace/workspaceClient";

export const COA_ROUTES = {
  list: "/finance/coa",
  createAccount: "/finance/coa/accounts/create",
  createOpeningBalance: "/finance/coa/opening-balances/create",
} as const;

export const COA_ACCOUNT_TYPES: ReadonlyArray<{
  value: CoaAccountType;
  label: string;
  groupLabel: string;
}> = [
  { value: "ASSET", label: "Asset", groupLabel: "Assets" },
  { value: "LIABILITY", label: "Liability", groupLabel: "Liabilities" },
  { value: "EQUITY", label: "Equity", groupLabel: "Equity" },
  { value: "REVENUE", label: "Revenue", groupLabel: "Revenue" },
  { value: "COGS", label: "COGS", groupLabel: "Cost of Goods Sold" },
  { value: "EXPENSE", label: "Expense", groupLabel: "Expenses" },
];

export const COA_STATUS_OPTIONS: ReadonlyArray<ErpSegmentedOption<CoaStatusFilter>> = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
];

export const COA_TYPE_FILTER_OPTIONS: ReadonlyArray<{
  value: CoaAccountType | "";
  label: string;
}> = [
  { value: "", label: "All types" },
  ...COA_ACCOUNT_TYPES.map((item) => ({ value: item.value, label: item.label })),
];

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export interface CoaWorkspaceSummary {
  totalCount: number;
  activeCount: number;
  archivedCount: number;
  systemCount: number;
  customCount: number;
  inUseCustomCount: number;
  branchScopedCount: number;
  submissionsCount: number;
  pendingSubmissionsCount: number;
  pendingSubmissionsAmount: number;
}

export function summarizeCoaWorkspace(
  accounts: CoaAccountDto[],
  submissions: OpeningBalanceSubmissionDto[],
): CoaWorkspaceSummary {
  let activeCount = 0;
  let archivedCount = 0;
  let systemCount = 0;
  let customCount = 0;
  let inUseCustomCount = 0;
  let branchScopedCount = 0;

  for (const account of accounts) {
    if (account.is_active) activeCount += 1;
    else archivedCount += 1;

    if (account.is_system_account) {
      systemCount += 1;
    } else {
      customCount += 1;
      if (account.is_used) inUseCustomCount += 1;
    }

    if (account.branch_id) branchScopedCount += 1;
  }

  let pendingSubmissionsCount = 0;
  let pendingSubmissionsAmount = 0;

  for (const submission of submissions) {
    const normalized = submission.status.toUpperCase();
    if (normalized.includes("PENDING") || normalized.includes("AWAITING")) {
      pendingSubmissionsCount += 1;
      pendingSubmissionsAmount += submission.amount;
    }
  }

  return {
    totalCount: accounts.length,
    activeCount,
    archivedCount,
    systemCount,
    customCount,
    inUseCustomCount,
    branchScopedCount,
    submissionsCount: submissions.length,
    pendingSubmissionsCount,
    pendingSubmissionsAmount,
  };
}

export interface CoaFilterState {
  search: string;
  statusFilter: CoaStatusFilter;
  typeFilter: CoaAccountType | "";
}

export function filterCoaAccounts(
  accounts: CoaAccountDto[],
  filter: CoaFilterState,
): CoaAccountDto[] {
  const query = filter.search.trim().toLowerCase();

  return accounts.filter((account) => {
    if (filter.statusFilter === "active" && !account.is_active) return false;
    if (filter.statusFilter === "archived" && account.is_active) return false;
    if (filter.typeFilter && account.account_type !== filter.typeFilter) return false;
    if (!query) return true;

    return (
      account.code.toLowerCase().includes(query) ||
      account.name.toLowerCase().includes(query)
    );
  });
}

export interface CoaAccountGroup {
  type: CoaAccountType;
  label: string;
  items: CoaAccountDto[];
}

export function groupCoaAccountsByType(accounts: CoaAccountDto[]): CoaAccountGroup[] {
  const buckets = new Map<CoaAccountType, CoaAccountDto[]>();

  for (const account of accounts) {
    const list = buckets.get(account.account_type);
    if (list) {
      list.push(account);
    } else {
      buckets.set(account.account_type, [account]);
    }
  }

  const groups: CoaAccountGroup[] = [];

  for (const definition of COA_ACCOUNT_TYPES) {
    const items = buckets.get(definition.value);
    if (!items || items.length === 0) continue;

    groups.push({
      type: definition.value,
      label: definition.groupLabel,
      items: [...items].sort((a, b) =>
        a.code.localeCompare(b.code, undefined, { numeric: true }),
      ),
    });
  }

  return groups;
}
