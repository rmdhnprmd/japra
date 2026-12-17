import type { PaginationMetaDto, ReplenishmentItemDto } from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

export type ReplenishmentTabKey =
  | "ACTIONABLE"
  | "CRITICAL"
  | "LOW"
  | "COVERED_BY_INCOMING"
  | "ALL";

export const REPLENISHMENT_TABS: ReadonlyArray<
  StatusLabelOption<ReplenishmentTabKey>
> = [
  { key: "ACTIONABLE", label: "Needs Reorder" },
  { key: "CRITICAL", label: "Critical" },
  { key: "LOW", label: "Low" },
  { key: "COVERED_BY_INCOMING", label: "Incoming Covered" },
  { key: "ALL", label: "All Monitored" },
];

export const EMPTY_REPLENISHMENT_META: PaginationMetaDto = {
  current_page: 1,
  last_page: 1,
  per_page: 25,
  total: 0,
  from: null,
  to: null,
  has_more: false,
};

export const INITIAL_REPLENISHMENT_SUMMARY = {
  total_tracked_items: 0,
  critical_count: 0,
  low_count: 0,
  covered_count: 0,
  healthy_count: 0,
  total_shortfall_qty: 0,
};

export function itemRowKey(item: ReplenishmentItemDto): string {
  return `${item.branch_id}:${item.product_id}`;
}

export function resolveReplenishmentStatusTone(
  status: ReplenishmentItemDto["status"],
): ErpStatusBadgeTone {
  switch (status) {
    case "CRITICAL":
      return "danger";
    case "LOW":
      return "warning";
    case "COVERED_BY_INCOMING":
      return "sky";
    default:
      return "mint";
  }
}
