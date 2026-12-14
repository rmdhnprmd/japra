import type {
  ProductDto,
  PurchaseRequisitionDetailDto,
  PurchaseRequisitionPriority,
  PurchaseRequisitionStatus,
} from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";

export type PrTabFilter = "ALL" | PurchaseRequisitionStatus;

export const PR_STATUS_TAB_LABELS: ReadonlyArray<StatusLabelOption<PrTabFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "CONVERTED", label: "Converted" },
  { key: "CANCELLED", label: "Cancelled" },
];

export const PR_PRIORITY_OPTIONS: ReadonlyArray<{
  value: PurchaseRequisitionPriority;
  label: string;
}> = [
  { value: "LOW", label: "Low" },
  { value: "NORMAL", label: "Normal" },
  { value: "HIGH", label: "High" },
  { value: "URGENT", label: "Urgent" },
];

export function resolvePrStatusTone(status: string): ErpStatusBadgeTone {
  switch (status.toUpperCase()) {
    case "APPROVED":
      return "mint";
    case "PENDING_APPROVAL":
      return "warning";
    case "CONVERTED":
      return "sky";
    case "CANCELLED":
      return "danger";
    default:
      return "neutral";
  }
}

export function resolvePrPriorityTone(priority: string): ErpStatusBadgeTone {
  switch (priority.toUpperCase()) {
    case "URGENT":
      return "danger";
    case "HIGH":
      return "peach";
    case "NORMAL":
      return "sky";
    default:
      return "neutral";
  }
}

export interface DraftPrLineState {
  key: string;
  product_id: string;
  qty_requested: string;
  estimated_unit_price: string;
  preferred_supplier_id: string;
  notes: string;
}

export function createEmptyDraftPrLine(
  key: string,
  products?: ProductDto[],
  branchId?: string | null,
): DraftPrLineState {
  const first = products?.[0];
  const avgCost = resolveBranchStock(first, branchId)?.avg_unit_cost;
  return {
    key,
    product_id: first?.id ?? "",
    qty_requested: "1",
    estimated_unit_price: avgCost && avgCost > 0 ? String(Math.round(avgCost)) : "0",
    preferred_supplier_id: "",
    notes: "",
  };
}

export function buildDraftPrLinesFromDetail(pr: PurchaseRequisitionDetailDto): DraftPrLineState[] {
  return pr.lines.map((line, idx) => ({
    key: `pr-line-${idx + 1}`,
    product_id: line.product_id,
    qty_requested: String(line.qty_requested),
    estimated_unit_price: String(line.estimated_unit_price),
    preferred_supplier_id: line.preferred_supplier_id ?? "",
    notes: line.notes ?? "",
  }));
}

export function calculateDraftPrTotal(lines: DraftPrLineState[]): {
  totalQty: number;
  estimatedTotal: number;
} {
  return lines.reduce(
    (acc, l) => {
      const qty = Math.max(0, Number(l.qty_requested) || 0);
      const price = Math.max(0, Number(l.estimated_unit_price) || 0);
      return {
        totalQty: acc.totalQty + qty,
        estimatedTotal: acc.estimatedTotal + qty * price,
      };
    },
    { totalQty: 0, estimatedTotal: 0 },
  );
}
