"use client";

import type { SupplierBillDetailDto } from "@japra/api-contract";
import { ErpBillLineItemsSection } from "@/components/erp/shared/documents/ErpBillLineItemsCard";

export function SupplierBillDetailLinesSection({
  bill,
}: {
  bill: SupplierBillDetailDto;
}) {
  return (
    <ErpBillLineItemsSection
      lines={bill.lines}
      notes={bill.notes}
      notesTitle="Verification Notes"
    />
  );
}

export { SupplierBillDetailOverviewSection } from "./SupplierBillDetailOverviewSection";
export { SupplierBillDetailSidebar } from "./SupplierBillDetailSidebar";
