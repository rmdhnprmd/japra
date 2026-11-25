"use client";

import type { BulkApproveResultDto } from "@japra/api-contract";

interface BulkApproveSummaryProps {
  summary: BulkApproveResultDto;
}

export function BulkApproveSummary({ summary }: BulkApproveSummaryProps) {
  return (
    <div className="space-y-2 rounded-xl border border-line bg-surface p-4 text-xs">
      <p className="font-semibold text-ink">Hasil Bulk Approve: {summary.summary}</p>
      {summary.skipped.length > 0 ? (
        <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-muted">
          {summary.skipped.map((s) => (
            <li key={s.id}>
              <span className="font-mono text-ink">{s.subject_reference ?? s.id.slice(0, 8)}</span>: {s.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
