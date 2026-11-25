"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const FINANCE_TABS = [
  { href: "/finance/ap", label: "AP 3-Way Match & Pay" },
  { href: "/finance/coa", label: "COA & Opening Balance" },
  { href: "/finance/journals", label: "Journals & GL" },
  { href: "/finance/cash-bank", label: "Cash, Bank & Recs" },
  { href: "/finance/reports", label: "Financial Reports" },
  { href: "/finance/periods", label: "Periods, SPT & Claims" },
] as const;

export function FinanceSubNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Finance sections" className="flex flex-wrap gap-2">
      {FINANCE_TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              active
                ? "border-accent bg-accent text-white"
                : "border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

