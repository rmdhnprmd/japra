"use client";

import { DdnsModuleSubNav } from "@/components/erp/shared/navigation/ErpModuleSubNav";

const SALES_LABELS = {
  "sales-invoices": "Invoices & AR",
} as const;

export function SalesSubNav() {
  return (
    <DdnsModuleSubNav
      operationKey="sales"
      labelOverrides={SALES_LABELS}
      ariaLabel="Sales sections"
    />
  );
}
