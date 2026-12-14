import type { CoaAccountDto, CoaAccountType } from "@japra/api-contract";
import type { ErpSegmentedOption } from "@/components/erp/shared/forms/ErpSegmentedControl";
import type { ActiveModuleBranch } from "@/components/erp/shared/utils/moduleBranchScope";
import type { UpdateCoaAccountPayload } from "@/lib/workspace/workspaceClient";

export type CoaAccountScopeMode = "tenant" | "branch";
export type CoaNormalBalance = "DEBIT" | "CREDIT";

export interface CoaAccountFormValues {
  code: string;
  name: string;
  accountType: CoaAccountType;
  branchScoped: boolean;
  isClearing: boolean;
}

export interface CoaAccountTypeMeta {
  label: string;
  groupLabel: string;
  codePrefix: string;
  normalBalance: CoaNormalBalance;
  normalBalanceLabel: string;
  statementLabel: string;
  hint: string;
  codePlaceholder: string;
  namePlaceholder: string;
}

export interface CoaAccountReadiness {
  completedRequired: number;
  totalRequired: number;
  isReady: boolean;
}

export const INITIAL_COA_ACCOUNT_FORM_VALUES: CoaAccountFormValues = {
  code: "",
  name: "",
  accountType: "ASSET",
  branchScoped: false,
  isClearing: false,
};

export const COA_SCOPE_OPTIONS: ReadonlyArray<
  ErpSegmentedOption<CoaAccountScopeMode>
> = [
  { value: "tenant", label: "Tenant-wide" },
  { value: "branch", label: "Branch-scoped" },
];

export const COA_ACCOUNT_TYPE_META: Record<CoaAccountType, CoaAccountTypeMeta> =
  {
    ASSET: {
      label: "Asset",
      groupLabel: "Assets",
      codePrefix: "1xxx",
      normalBalance: "DEBIT",
      normalBalanceLabel: "Debit Normal",
      statementLabel: "Balance Sheet",
      hint: "Resources owned by the business such as cash, bank accounts, receivables, inventory, and fixed assets.",
      codePlaceholder: "e.g., 1101-BR01",
      namePlaceholder: "e.g., Petty Cash — Branch 01",
    },
    LIABILITY: {
      label: "Liability",
      groupLabel: "Liabilities",
      codePrefix: "2xxx",
      normalBalance: "CREDIT",
      normalBalanceLabel: "Credit Normal",
      statementLabel: "Balance Sheet",
      hint: "Financial obligations owed to suppliers, tax authorities, employees, or lenders.",
      codePlaceholder: "e.g., 2105",
      namePlaceholder: "e.g., Accrued Utilities Payable",
    },
    EQUITY: {
      label: "Equity",
      groupLabel: "Equity",
      codePrefix: "3xxx",
      normalBalance: "CREDIT",
      normalBalanceLabel: "Credit Normal",
      statementLabel: "Balance Sheet",
      hint: "Owner capital contributions, retained earnings, and opening balance equity.",
      codePlaceholder: "e.g., 3102",
      namePlaceholder: "e.g., Paid-in Capital Reserve",
    },
    REVENUE: {
      label: "Revenue",
      groupLabel: "Revenue",
      codePrefix: "4xxx",
      normalBalance: "CREDIT",
      normalBalanceLabel: "Credit Normal",
      statementLabel: "Income Statement",
      hint: "Operating income generated from product sales, services, or ancillary revenue streams.",
      codePlaceholder: "e.g., 4105",
      namePlaceholder: "e.g., Catering & Event Revenue",
    },
    COGS: {
      label: "COGS",
      groupLabel: "Cost of Goods Sold",
      codePrefix: "5xxx",
      normalBalance: "DEBIT",
      normalBalanceLabel: "Debit Normal",
      statementLabel: "Income Statement",
      hint: "Direct costs of purchasing or producing goods and raw materials sold to customers.",
      codePlaceholder: "e.g., 5102",
      namePlaceholder: "e.g., Packaging & Direct Materials",
    },
    EXPENSE: {
      label: "Expense",
      groupLabel: "Expenses",
      codePrefix: "6xxx",
      normalBalance: "DEBIT",
      normalBalanceLabel: "Debit Normal",
      statementLabel: "Income Statement",
      hint: "Operating overheads including payroll, rent, utilities, marketing, and administrative costs.",
      codePlaceholder: "e.g., 6204-BR01",
      namePlaceholder: "e.g., Branch Store Utilities",
    },
  };

export function resolveCoaBranchLabel(
  branchId: string | null | undefined,
  activeBranches: ActiveModuleBranch[],
): string {
  if (!branchId) return "Tenant-wide";
  const branch = activeBranches.find((item) => item.id === branchId);
  if (!branch) return "Branch-scoped";
  return branch.code ? `${branch.code} — ${branch.name}` : branch.name;
}

export function resolveCoaTargetBranchId(
  branchScoped: boolean,
  effectiveBranchId: string,
  branchParam?: string | null,
): string | null {
  if (!branchScoped) return null;
  return effectiveBranchId || branchParam || null;
}

export function computeCoaAccountReadiness(
  values: CoaAccountFormValues,
  resolvedBranchId: string | null,
): CoaAccountReadiness {
  const checks = [
    Boolean(values.code.trim()),
    Boolean(values.name.trim()),
    ...(values.branchScoped ? [Boolean(resolvedBranchId)] : []),
  ];
  const completedRequired = checks.filter(Boolean).length;
  return {
    completedRequired,
    totalRequired: checks.length,
    isReady: completedRequired === checks.length,
  };
}

export function validateCoaAccountForm(
  values: CoaAccountFormValues,
  resolvedBranchId: string | null,
): string | null {
  if (!values.code.trim()) {
    return "Account code is required.";
  }

  if (!values.name.trim()) {
    return "Account name is required.";
  }

  if (values.branchScoped && !resolvedBranchId) {
    return "Select a target branch for branch-scoped accounts.";
  }

  return null;
}

export function buildCreateCoaAccountPayload(
  values: CoaAccountFormValues,
  resolvedBranchId: string | null,
) {
  return {
    branch_id: resolvedBranchId,
    code: values.code.trim(),
    name: values.name.trim(),
    account_type: values.accountType,
    is_interbranch_clearing: values.isClearing,
  };
}

export function coaAccountToFormValues(
  account: CoaAccountDto,
): CoaAccountFormValues {
  return {
    code: account.code,
    name: account.name,
    accountType: account.account_type,
    branchScoped: Boolean(account.branch_id),
    isClearing: account.is_interbranch_clearing,
  };
}

export function canSubmitCoaEdit(
  values: CoaAccountFormValues,
  branchId: string,
  isUsed: boolean,
): boolean {
  if (isUsed) {
    return Boolean(values.name.trim());
  }
  return Boolean(
    values.code.trim() &&
      values.name.trim() &&
      (!values.branchScoped || branchId),
  );
}

export function hasCoaAccountChanges(
  current: CoaAccountFormValues,
  initial: CoaAccountFormValues,
  branchId: string,
  initialBranchId: string,
  isUsed: boolean,
): boolean {
  if (current.name.trim() !== initial.name.trim()) return true;
  if (isUsed) return false;

  const currentBranchId = current.branchScoped ? branchId : "";
  const effectiveInitialBranchId = initial.branchScoped ? initialBranchId : "";

  return (
    current.code.trim() !== initial.code.trim() ||
    current.accountType !== initial.accountType ||
    current.branchScoped !== initial.branchScoped ||
    currentBranchId !== effectiveInitialBranchId ||
    current.isClearing !== initial.isClearing
  );
}

export function buildUpdateCoaAccountPayload(
  values: CoaAccountFormValues,
  branchId: string,
  isUsed: boolean,
): UpdateCoaAccountPayload {
  const trimmedName = values.name.trim();
  if (isUsed) {
    return { name: trimmedName };
  }

  return {
    code: values.code.trim(),
    name: trimmedName,
    account_type: values.accountType,
    branch_id: values.branchScoped ? branchId || null : null,
    is_interbranch_clearing: values.isClearing,
  };
}
