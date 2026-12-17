"use client";

import type { SupplierBillDetailDto } from "@japra/api-contract";
import { ErpBillDetailSidebar } from "@/components/erp/shared/documents/ErpBillDetailSidebar";
import { resolveSupplierBillBadgeTone } from "./supplierBillsWorkspaceUtils";

export function SupplierBillDetailSidebar({
  bill,
  subtotal,
  taxAmount,
  outstanding,
}: {
  bill: SupplierBillDetailDto;
  subtotal: number;
  taxAmount: number;
  outstanding: number;
}) {
  return (
    <ErpBillDetailSidebar
      bill={bill}
      subtotal={subtotal}
      taxAmount={taxAmount}
      outstanding={outstanding}
      statusTone={resolveSupplierBillBadgeTone(bill.status)}
      statusBadgeMono
    />
  );
}
