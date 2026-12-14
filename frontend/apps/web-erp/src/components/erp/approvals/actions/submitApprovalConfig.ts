import type { WorkspaceContextDto } from "@japra/api-contract";

export const DEFAULT_APPROVAL_SUBJECT_TYPE = "PURCHASE_ORDER";
export const DEFAULT_APPROVAL_AMOUNT = "1500000";
export const APPROVAL_SUMMARY_MAX_LENGTH = 240;

export const APPROVAL_SUBJECT_GROUPS: ReadonlyArray<{
  label: string;
  types: readonly string[];
}> = [
  {
    label: "Purchasing & Sales",
    types: ["PURCHASE_ORDER", "SUPPLIER_BILL", "SALES_ORDER", "CREDIT_NOTE"],
  },
  {
    label: "Inventory",
    types: ["STOCK_OPNAME", "BRANCH_TRANSFER"],
  },
  {
    label: "Finance & Controls",
    types: ["MANUAL_JOURNAL", "BANK_RECONCILIATION", "PERIOD_REOPEN"],
  },
  {
    label: "Payroll",
    types: ["PAYROLL_FINAL"],
  },
];

export interface ApprovalSubjectMeta {
  refPlaceholder: string;
  summaryPlaceholder: string;
}

const SUBJECT_META_BY_TYPE: Record<string, ApprovalSubjectMeta> = {
  PURCHASE_ORDER: {
    refPlaceholder: "PO-2026-0099",
    summaryPlaceholder: "Branch operational stock purchase...",
  },
  SUPPLIER_BILL: {
    refPlaceholder: "BILL-2026-0042",
    summaryPlaceholder: "Monthly supplier invoice settlement...",
  },
  SALES_ORDER: {
    refPlaceholder: "SO-2026-0118",
    summaryPlaceholder: "Wholesale B2B sales order above standard terms...",
  },
  CREDIT_NOTE: {
    refPlaceholder: "CN-2026-0014",
    summaryPlaceholder: "Customer return credit memo adjustment...",
  },
  STOCK_OPNAME: {
    refPlaceholder: "OPN-2026-0008",
    summaryPlaceholder: "Cycle count inventory variance adjustment...",
  },
  BRANCH_TRANSFER: {
    refPlaceholder: "TRF-2026-0021",
    summaryPlaceholder: "Inter-branch stock replenishment transfer...",
  },
  MANUAL_JOURNAL: {
    refPlaceholder: "JV-2026-0055",
    summaryPlaceholder: "Month-end accrual reclassification entry...",
  },
  BANK_RECONCILIATION: {
    refPlaceholder: "RECON-2026-03",
    summaryPlaceholder: "Bank statement reconciliation variance adjustment...",
  },
  PERIOD_REOPEN: {
    refPlaceholder: "PER-2026-02",
    summaryPlaceholder: "Reopen closed accounting period for posting correction...",
  },
  PAYROLL_FINAL: {
    refPlaceholder: "PAY-2026-03",
    summaryPlaceholder: "Monthly payroll finalization batch...",
  },
};

const DEFAULT_SUBJECT_META: ApprovalSubjectMeta = {
  refPlaceholder: "DOC-2026-0001",
  summaryPlaceholder: "Describe the business purpose of this submission...",
};

export function getApprovalSubjectMeta(subjectType: string): ApprovalSubjectMeta {
  return SUBJECT_META_BY_TYPE[subjectType] ?? DEFAULT_SUBJECT_META;
}

export type ValidateSubmitApprovalResult =
  | { ok: true; trimmedSummary: string; parsedAmount: number }
  | { ok: false; error: string };

export function validateSubmitApprovalDraft(draft: {
  summary: string;
  amount: string;
}): ValidateSubmitApprovalResult {
  const trimmedSummary = draft.summary.trim();
  if (!trimmedSummary) {
    return {
      ok: false,
      error: "Document Summary is required and cannot be blank.",
    };
  }

  const trimmedAmount = draft.amount.trim();
  const parsedAmount = trimmedAmount === "" ? Number.NaN : Number(trimmedAmount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
    return {
      ok: false,
      error: "Amount must be a valid non-negative number.",
    };
  }

  return {
    ok: true,
    trimmedSummary,
    parsedAmount,
  };
}

export function resolveSubmitBranchLabel(
  context: WorkspaceContextDto | null | undefined,
  selectedBranchId: string,
): string | null {
  if (!selectedBranchId || selectedBranchId === "ALL" || !context) {
    return null;
  }

  for (const unit of context.organization.business_units) {
    const matched = unit.branches.find((branch) => branch.id === selectedBranchId);
    if (matched) {
      return matched.code ? `${matched.code} · ${matched.name}` : matched.name;
    }
  }

  return null;
}
