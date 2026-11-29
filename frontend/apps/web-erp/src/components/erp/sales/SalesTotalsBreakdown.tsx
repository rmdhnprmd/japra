import type { DraftSalesTotals } from "@/components/erp/sales/salesLineUtils";
import { ErpDocumentTotalsBreakdown } from "@/components/erp/shared/ErpDocumentSummary";

interface SalesTotalsBreakdownProps {
  totals: DraftSalesTotals;
}

export function SalesTotalsBreakdown({ totals }: SalesTotalsBreakdownProps) {
  return (
    <ErpDocumentTotalsBreakdown
      subtotal={totals.subtotal}
      discount={totals.discount}
      tax={totals.tax}
      total={totals.total}
    />
  );
}
