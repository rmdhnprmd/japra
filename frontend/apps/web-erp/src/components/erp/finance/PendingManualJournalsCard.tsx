import type { PendingManualJournalApprovalDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

interface PendingManualJournalsCardProps {
  items: PendingManualJournalApprovalDto[];
}

export function PendingManualJournalsCard({ items }: PendingManualJournalsCardProps) {
  if (items.length === 0) return null;

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
        Manual Journals Awaiting Approval
      </h3>
      <div className="mt-2 space-y-1.5 text-xs">
        {items.map((p) => (
          <div key={p.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/60 px-3 py-2">
            <span>
              {p.subject_reference} — {p.subject_summary} (Maker: {p.maker_name})
            </span>
            <span className="font-mono">
              {formatIdr(p.amount)} · Tier {p.tier_level} · {p.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
