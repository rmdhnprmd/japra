import type {
  ProductDto,
  PurchaseRequisitionDetailDto,
  PurchaseRfqStatus,
} from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

export type RfqTabFilter = "ALL" | PurchaseRfqStatus;

export const RFQ_STATUS_TAB_LABELS: ReadonlyArray<StatusLabelOption<RfqTabFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "OPEN", label: "Open" },
  { key: "EVALUATING", label: "Evaluating" },
  { key: "AWARDED", label: "Awarded" },
  { key: "CANCELLED", label: "Cancelled" },
];

export function resolveRfqStatusTone(status: string): ErpStatusBadgeTone {
  switch (status.toUpperCase()) {
    case "AWARDED":
      return "mint";
    case "OPEN":
      return "sky";
    case "EVALUATING":
      return "peach";
    case "CANCELLED":
      return "danger";
    default:
      return "neutral";
  }
}

export function resolveVendorQuoteStatusTone(status: string): ErpStatusBadgeTone {
  switch (status.toUpperCase()) {
    case "AWARDED":
      return "mint";
    case "QUOTED":
      return "sky";
    case "DECLINED":
      return "danger";
    default:
      return "neutral";
  }
}

export interface DraftRfqLineState {
  key: string;
  product_id: string;
  qty_requested: string;
  target_unit_price: string;
  notes: string;
}

export function createEmptyDraftRfqLine(
  key: string,
  products?: ProductDto[],
  branchId?: string | null,
): DraftRfqLineState {
  const first = products?.[0];
  const avg = resolveBranchStock(first, branchId)?.avg_unit_cost;
  return {
    key,
    product_id: first?.id ?? "",
    qty_requested: "1",
    target_unit_price: avg && avg > 0 ? String(Math.round(avg)) : "",
    notes: "",
  };
}

export function buildRfqPrefillFromPr(pr: PurchaseRequisitionDetailDto) {
  const lines: DraftRfqLineState[] = pr.lines.map((l, idx) => ({
    key: `pr-rfq-${idx + 1}`,
    product_id: l.product_id,
    qty_requested: String(l.qty_requested),
    target_unit_price:
      l.estimated_unit_price > 0 ? String(l.estimated_unit_price) : "",
    notes: l.notes ?? "",
  }));
  const preferredSupplierIds = Array.from(
    new Set(
      pr.lines
        .map((l) => l.preferred_supplier_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  return { lines, preferredSupplierIds };
}
