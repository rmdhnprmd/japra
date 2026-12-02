import type { ApprovalItemDto } from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

export const APPROVAL_STATUS_TONE: Record<string, ErpStatusBadgeTone> = {
  APPROVED: "mint",
  REJECTED: "danger",
  ESCALATED: "peach",
  REQUEST_CHANGES: "warning",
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
    : `On-time · ${item.cumulative_age_hours}h`;
}

export function resolveApprovalSourceHref(item: ApprovalItemDto): string | null {
  if (!item.subject_id) return null;
  const type = item.subject_type.toUpperCase();
  if (type === "SO" || type === "SALES_ORDER") return `/sales/orders/${item.subject_id}`;
  if (type === "PO" || type === "PURCHASE_ORDER") return `/purchasing/orders/${item.subject_id}`;
  if (type === "SUPPLIER_BILL") return `/purchasing/bills/${item.subject_id}`;
  if (type === "CREDIT_NOTE") return `/sales/credit-notes/${item.subject_id}`;
  return null;
}
