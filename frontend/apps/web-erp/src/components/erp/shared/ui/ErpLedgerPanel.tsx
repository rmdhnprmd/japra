import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ErpLedgerPanelProps {
  children: ReactNode;
  className?: string;
}

/**
 * Hairline-divided list container for ledger-like records (accounts, balances,
 * positions). One bordered surface, rows separated by rules, no nested cards.
 */
export function ErpLedgerPanel({ children, className }: ErpLedgerPanelProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[var(--erp-r-tile)] border border-line",
        "divide-y divide-line",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface ErpLedgerGroupProps {
  id: string;
  label: string;
  count?: number;
  /** Formatted subtotal shown at the group's right edge. */
  total?: ReactNode;
  children: ReactNode;
}

/**
 * Labelled group inside an `ErpLedgerPanel`: a quiet header row carrying the
 * group name, count and subtotal, followed by its rows as a list.
 */
export function ErpLedgerGroup({ id, label, count, total, children }: ErpLedgerGroupProps) {
  return (
    <section aria-labelledby={id}>
      <header className="flex items-baseline justify-between gap-4 bg-surface-2/50 px-4 py-2.5 sm:px-5">
        <h3 id={id} className="text-xs font-medium text-muted">
          {label}
          {typeof count === "number" ? (
            <span className="ml-1.5 tabular-nums text-muted/80">· {count}</span>
          ) : null}
        </h3>
        {total ? (
          <span className="font-mono text-xs font-medium tabular-nums text-ink">{total}</span>
        ) : null}
      </header>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}
