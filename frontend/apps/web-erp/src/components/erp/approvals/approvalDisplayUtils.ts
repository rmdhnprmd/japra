import type { ApprovalItemDto, WorkspaceContextDto } from "@japra/api-contract";
import type { ErpDocumentAuditEntry } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel } from "@/lib/workspace/formatters";

const APPROVAL_TONE_OVERRIDES = {
  ESCALATED: "peach",
} as const;

export function resolveApprovalStatusTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, APPROVAL_TONE_OVERRIDES, "surface");
}

export const APPROVAL_STATUS_TONE: Record<string, ErpStatusBadgeTone> = {
  APPROVED: resolveApprovalStatusTone("APPROVED"),
  REJECTED: resolveApprovalStatusTone("REJECTED"),
  ESCALATED: resolveApprovalStatusTone("ESCALATED"),
  REQUEST_CHANGES: resolveApprovalStatusTone("REQUEST_CHANGES"),
};

export function isApprovalQueueStatus(status: string): boolean {
  return status === "PENDING" || status === "ESCALATED";
}

export function formatApprovalSlaStatus(item: ApprovalItemDto): string {
  if (item.sla_paused_at) {
    return `SLA Paused · ${item.cumulative_age_hours}h`;
  }
  return item.is_overdue
    ? `Overdue · ${item.cumulative_age_hours}h`
    : `On time · ${item.cumulative_age_hours}h`;
}

export interface ApprovalDocumentDisplay {
  title: string;
  subtitle: string | null;
}

export function resolveApprovalDocumentDisplay(item: ApprovalItemDto): ApprovalDocumentDisplay {
  const typeLabel = formatEnumLabel(item.subject_type);
  const reference = item.subject_reference?.trim() || null;

  if (!reference) {
    return { title: typeLabel, subtitle: null };
  }

  return {
    title: reference,
    subtitle: reference.toLowerCase() === typeLabel.toLowerCase() ? null : typeLabel,
  };
}

export interface ApprovalCounterpartyDisplay {
  kind: "SUPPLIER" | "CUSTOMER" | "INTERNAL";
  label: string | null;
  primary: string;
  secondary?: string | null;
  picName?: string | null;
  avatarDataUrl?: string | null;
}

export const APPROVAL_COUNTERPARTY_TONE: Record<
  ApprovalCounterpartyDisplay["kind"],
  ErpStatusBadgeTone
> = {
  SUPPLIER: "peach",
  CUSTOMER: "mint",
  INTERNAL: "surface",
};

const INTERNAL_MODULE_MAP: Record<string, string> = {
  MANUAL_JOURNAL: "Finance",
  OPENING_BALANCE: "Finance",
  BANK_RECONCILIATION_ADJ: "Finance",
  PERIOD_LOCK: "Finance",
  PERIOD_REOPEN: "Finance",
  SHORTAGE_CLAIM_WRITE_OFF: "Finance",
  STOCK_OPNAME: "Inventory",
  BRANCH_TRANSFER: "Inventory",
  POS_REFUND: "Retail",
  PROJECT_MILESTONE_BILLING: "Projects",
  PROJECT_TIMESHEET: "Projects",
  ASSET_MAINTENANCE: "Assets",
  ASSET_DEPRECIATION: "Assets",
  ASSET_DISPOSAL: "Assets",
};

export function resolveApprovalCounterparty(item: ApprovalItemDto): ApprovalCounterpartyDisplay {
  const details = item.subject_details;

  if (details) {
    if (
      details.kind === "SUPPLIER_BANK_CHANGE" ||
      details.kind === "PO" ||
      details.kind === "SUPPLIER_BILL" ||
      details.kind === "AP_SETTLEMENT"
    ) {
      if (details.supplier_name) {
        return {
          kind: "SUPPLIER",
          label: "Supplier",
          primary: details.supplier_name,
          secondary: details.supplier_code ?? null,
          picName: details.supplier_pic_name ?? null,
          avatarDataUrl: details.supplier_avatar_data_url ?? null,
        };
      }
    }

    if (
      details.kind === "SALES_ORDER" ||
      details.kind === "AR_VERIFICATION" ||
      details.kind === "CUSTOMER_REFUND" ||
      details.kind === "GENERIC"
    ) {
      if (details.customer_name) {
        return {
          kind: "CUSTOMER",
          label: "Customer",
          primary: details.customer_name,
          secondary: details.customer_code ?? null,
          picName: details.customer_pic_name ?? null,
          avatarDataUrl: details.customer_avatar_data_url ?? null,
        };
      }
    }
  }

  const type = item.subject_type.toUpperCase();
  if (type === "PAYROLL_FINAL" || item.is_payroll_final) {
    return {
      kind: "INTERNAL",
      label: "HR",
      primary: item.payroll_sub_batch ? `${formatEnumLabel(item.payroll_sub_batch)} Batch` : "Internal",
    };
  }

  const moduleLabel = INTERNAL_MODULE_MAP[type] ?? null;
  return {
    kind: "INTERNAL",
    label: moduleLabel,
    primary: "Internal",
  };
}

export function resolveApprovalCompanyAvatar(
  branchId: string,
  fallbackName: string,
  context: WorkspaceContextDto | null | undefined,
): { src: string | null; name: string } {
  const matchedUnit = context?.organization.business_units.find((unit) =>
    unit.branches.some((branch) => branch.id === branchId),
  );

  return {
    src: matchedUnit?.logo_data_url ?? context?.tenant?.logo_data_url ?? null,
    name:
      matchedUnit?.brand_name?.trim() ||
      matchedUnit?.name?.trim() ||
      context?.tenant?.display_name?.trim() ||
      fallbackName,
  };
}

export function resolveApprovalSourceHref(item: ApprovalItemDto): string | null {
  if (!item.subject_id) return null;
  if (!item.subject_details || item.subject_details.kind === "GENERIC") return null;
  const type = item.subject_type.toUpperCase();
  if (type === "SO" || type === "SALES_ORDER") return `/sales/orders/${item.subject_id}`;
  if (type === "PO" || type === "PURCHASE_ORDER") return `/purchasing/orders/${item.subject_id}`;
  if (type === "SUPPLIER_BILL") return `/purchasing/bills/${item.subject_id}`;
  if (type === "AP_SETTLEMENT" || type === "SUPPLIER_BILL_VERIFY") {
    return `/finance/ap/${item.subject_id}`;
  }
  if (type === "BANK_RECONCILIATION_ADJ") {
    return `/finance/cash-bank/reconciliations/${item.subject_id}`;
  }
  if (type === "PERIOD_LOCK" || type === "PERIOD_REOPEN") {
    return `/finance/periods/${item.subject_id}`;
  }
  if (type === "SHORTAGE_CLAIM_WRITE_OFF") {
    return `/finance/periods/shortage-claims/${item.subject_id}`;
  }
  if (type === "CREDIT_NOTE") return `/sales/credit-notes/${item.subject_id}`;
  if (type === "AR_VERIFICATION") return `/sales/invoices/${item.subject_id}`;
  if (type === "CUSTOMER_REFUND" && item.subject_details.kind === "CUSTOMER_REFUND") {
    return `/sales/customers/${item.subject_details.customer_id}`;
  }
  if (type === "PROJECT_MILESTONE_BILLING") return "/projects";
  if (type === "PROJECT_TIMESHEET") return "/projects/timesheets";
  if (type === "ASSET_MAINTENANCE" || type === "ASSET_DEPRECIATION" || type === "ASSET_DISPOSAL") {
    return "/assets";
  }
  return null;
}

export function buildApprovalAuditEntries(item: ApprovalItemDto): ErpDocumentAuditEntry[] {
  const entries: ErpDocumentAuditEntry[] = [
    {
      label: "Submitted",
      actor: item.maker_name,
      timestamp: item.first_submitted_at,
      statusHint: item.resubmit_count > 0 ? `Resubmitted ${item.resubmit_count}×` : null,
    },
  ];

  const normalizedDecisionNotes = item.decision_notes?.trim() ?? "";
  const hasDecisionNoteInTimeline = Boolean(
    normalizedDecisionNotes &&
      item.timeline.some((step) => step.notes?.trim() === normalizedDecisionNotes),
  );

  if (item.decided_by_name || item.decided_at) {
    entries.push({
      label: "Decision",
      actor: item.decided_by_name ?? formatEnumLabel(item.status),
      statusHint: formatEnumLabel(item.status),
      timestamp: item.decided_at,
      note: !hasDecisionNoteInTimeline && normalizedDecisionNotes ? normalizedDecisionNotes : null,
    });
  } else {
    entries.push({
      label: "Status",
      actor: formatEnumLabel(item.status),
      statusHint: item.is_overdue ? "SLA Overdue" : null,
      note: !hasDecisionNoteInTimeline && normalizedDecisionNotes ? normalizedDecisionNotes : null,
    });
  }

  return entries;
}
