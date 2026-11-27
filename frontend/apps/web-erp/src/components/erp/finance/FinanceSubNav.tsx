"use client";

import { DdnsModuleSubNav } from "@/components/erp/shared/ErpModuleSubNav";

const FINANCE_LABELS = {
  "finance-ap": "AP 3-Way Match & Pay",
  "finance-coa": "COA & Opening Balance",
  "finance-journals": "Journals & GL",
  "finance-cash-bank": "Cash, Bank & Recs",
  "finance-periods": "Periods, SPT & Claims",
} as const;

export function FinanceSubNav() {
  return (
    <DdnsModuleSubNav
      operationKey="finance"
      labelOverrides={FINANCE_LABELS}
      variant="pills"
      ariaLabel="Finance sections"
    />
  );
}
