import type { ReactNode } from "react";

interface FinanceQueueRow {
  id: string;
  left: ReactNode;
  right: ReactNode;
}

interface FinanceQueueCardProps {
  title: string;
  rows: FinanceQueueRow[];
}

/**
 * Shared finance queue summary card displaying pending or recently submitted ledger approvals.
 */
export function FinanceQueueCard({ title, rows }: FinanceQueueCardProps) {
  if (rows.length === 0) return null;

  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</h3>
      <div className="mt-3.5 space-y-2 text-xs">
        {rows.map((row) => (
          <div
            key={row.id}
            className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/60 px-3.5 py-2"
          >
            <span>{row.left}</span>
            <span className="font-mono">{row.right}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
