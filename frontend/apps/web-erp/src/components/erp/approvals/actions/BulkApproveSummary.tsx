"use client";

import type { BulkApproveResultDto } from "@japra/api-contract";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";

interface BulkApproveSummaryProps {
  summary: BulkApproveResultDto;
}

export function BulkApproveSummary({ summary }: BulkApproveSummaryProps) {
  return (
    <ErpCallout tone="neutral" className="space-y-2 bg-surface p-4">
      <p className="font-semibold text-ink">Bulk Approve Result: {summary.summary}</p>
      {summary.skipped.length > 0 ? (
        <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-muted">
          {summary.skipped.map((s) => (
            <li key={s.id}>
              <span className="font-mono text-ink">{s.subject_reference ?? s.id.slice(0, 8)}</span>: {s.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </ErpCallout>
  );
}
