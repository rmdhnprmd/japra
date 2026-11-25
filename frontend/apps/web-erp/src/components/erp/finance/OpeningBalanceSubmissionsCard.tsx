import type { OpeningBalanceSubmissionDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

interface OpeningBalanceSubmissionsCardProps {
  submissions: OpeningBalanceSubmissionDto[];
}

export function OpeningBalanceSubmissionsCard({
  submissions,
}: OpeningBalanceSubmissionsCardProps) {
  if (submissions.length === 0) return null;

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
        Recent Opening Balance Submissions
      </h3>
      <div className="mt-2 space-y-1.5 text-xs">
        {submissions.map((s) => (
          <div key={s.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/60 px-3 py-2">
            <span>
              {s.subject_summary} · {s.branch_name}
            </span>
            <span className="font-mono">
              {formatIdr(s.amount)} · <strong>{s.status}</strong>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
