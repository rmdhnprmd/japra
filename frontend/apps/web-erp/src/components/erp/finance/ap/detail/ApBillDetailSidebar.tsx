"use client";

import type { ApBillDetailDto } from "@japra/api-contract";
import { formatCompactSodPath } from "@/components/erp/finance/ap/apBillsUtils";
import { BILL_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpBillDetailSidebar } from "@/components/erp/shared/documents/ErpBillDetailSidebar";

export function ApBillDetailSidebar({
  bill,
  subtotal,
  taxAmount,
  outstanding,
}: {
  bill: ApBillDetailDto;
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
      statusTone={BILL_STATUS_TONES[bill.status] ?? "neutral"}
      openBalanceLabel="Open AP Balance"
      nonPoLabel="Direct Bill"
      extraSpecRowsAfterStatus={[
        {
          label: "SoD Routing",
          value: formatCompactSodPath(bill.sod_path),
        },
      ]}
    />
  );
}
