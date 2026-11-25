"use client";

import { ErpModuleSubNav } from "@/components/erp/shared/ErpModuleSubNav";

const FINANCE_TABS = [
  { href: "/finance/ap", label: "AP 3-Way Match & Pay" },
  { href: "/finance/coa", label: "COA & Opening Balance" },
  { href: "/finance/journals", label: "Journals & GL" },
  { href: "/finance/cash-bank", label: "Cash, Bank & Recs" },
  { href: "/finance/reports", label: "Financial Reports" },
  { href: "/finance/periods", label: "Periods, SPT & Claims" },
] as const;

export function FinanceSubNav() {
  return (
    <ErpModuleSubNav
      variant="pills"
      ariaLabel="Finance sections"
      tabs={FINANCE_TABS}
    />
  );
}
