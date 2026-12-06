"use client";

import { DdnsModuleSubNav } from "@/components/erp/shared/navigation/ErpModuleSubNav";

const FINANCE_LABELS = {
  "finance-ap": "AP 3-Way Match & Pay",
  "finance-coa": "COA & Opening Balance",
  "finance-journals": "Journals & GL",
  "finance-cash-bank": "Cash, Bank & Recs",
  "finance-periods": "Periods, SPT & Claims",
  "finance-currencies": "Multi-Currency & FX",
} as const;

export function FinanceSubNav() {
  return (
    <DdnsModuleSubNav
      operationKey="finance"
      labelOverrides={FINANCE_LABELS}
      ariaLabel="Finance sections"
    />
  );
}
