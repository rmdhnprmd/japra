"use client";

import { DdnsModuleSubNav } from "@/components/erp/shared/navigation/ErpModuleSubNav";

const PURCHASING_LABELS = {
  "purchasing-grn": "Goods Received (GRN)",
} as const;

export function PurchasingSubNav() {
  return (
    <DdnsModuleSubNav
      operationKey="purchasing"
      labelOverrides={PURCHASING_LABELS}
      ariaLabel="Purchasing sections"
    />
  );
}
