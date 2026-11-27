"use client";

import { DdnsModuleSubNav } from "@/components/erp/shared/ErpModuleSubNav";

const SALES_LABELS = {
  "sales-invoices": "Invoices & AR",
} as const;

export function SalesSubNav() {
  return (
    <DdnsModuleSubNav
      operationKey="sales"
      labelOverrides={SALES_LABELS}
      variant="pills"
      ariaLabel="Sales sections"
    />
  );
}
