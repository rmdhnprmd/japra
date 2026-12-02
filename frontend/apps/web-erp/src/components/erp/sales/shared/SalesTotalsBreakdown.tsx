import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpDocumentTotalsBreakdown } from "@/components/erp/shared/documents/ErpDocumentSummary";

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
