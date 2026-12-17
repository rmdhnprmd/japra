import type { ControlsApprovalRuleDto } from "@japra/api-contract";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

export interface RuleDraft {
  managerLimit: string;
  hardCap: string;
  branchSla: string;
  taSla: string;
  onlinePin: string;
}

export function buildDefaultRuleDraft(rule: ControlsApprovalRuleDto): RuleDraft {
  return {
    managerLimit: String(Math.round(rule.manager_limit)),
    hardCap: String(Math.round(rule.hard_cap)),
    branchSla: String(rule.branch_sla_business_days),
    taSla: String(rule.ta_sla_business_days),
    onlinePin: "",
  };
}

export function isRuleDraftDirty(rule: ControlsApprovalRuleDto, draft: RuleDraft): boolean {
  return (
    draft.managerLimit !== String(Math.round(rule.manager_limit)) ||
    draft.hardCap !== String(Math.round(rule.hard_cap)) ||
    draft.branchSla !== String(rule.branch_sla_business_days) ||
    draft.taSla !== String(rule.ta_sla_business_days) ||
    draft.onlinePin.length > 0
  );
}

const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  B2B_SALES: "B2B Sales",
  CUSTOMER_REFUND: "Customer Refund",
  FINANCE_JOURNAL: "Finance Journal & Payroll",
  POS_VOID: "POS Void",
  PROJECTS_ASSETS: "Projects & Fixed Assets",
  PURCHASE_ORDER: "Purchase Order",
  STOCK_ADJUSTMENT: "Stock Adjustment",
  SUPPLIER_BILL: "Supplier Bill",
};

export function formatTransactionLabel(type: string): string {
  if (TRANSACTION_TYPE_LABELS[type]) {
    return TRANSACTION_TYPE_LABELS[type];
  }
  return type
    .toLowerCase()
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

export function formatGroupedDigits(raw: string): string {
  if (!raw) return "";
  const numeric = Number(raw);
  if (!Number.isFinite(numeric)) return raw;
  return formatGroupedNumber(numeric);
}
