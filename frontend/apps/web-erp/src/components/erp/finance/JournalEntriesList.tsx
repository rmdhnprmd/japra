"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatIdr } from "@/lib/workspace/formatters";

interface JournalEntriesListProps {
  entries: JournalEntryDto[];
  canCreateJournal: boolean;
  submitting: boolean;
  onReverse: (journalId: string, reason: string) => Promise<boolean>;
}

export function JournalEntriesList({
  entries,
  canCreateJournal,
  submitting,
  onReverse,
}: JournalEntriesListProps) {
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  if (entries.length === 0) {
    return <ErpStatusBox message="No posted journal entries found." />;
  }

  async function handleConfirmReverse(journalId: string) {
    if (reverseReason.trim().length < 5) return;
    const ok = await onReverse(journalId, reverseReason.trim());
    if (ok) {
      setReversingId(null);
      setReverseReason("");
    }
  }

  return (
    <div className="space-y-3">
      {entries.map((je) => (
        <div key={je.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold text-accent">
                {je.journal_number} · {je.source_type}
              </p>
              <p className="text-xs font-medium text-ink">{je.description}</p>
              <p className="text-[11px] text-muted">
                {je.posting_date} · {je.branch_name}
                {je.reversal_of_journal_id ? " · Append-Only Reversal" : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {je.is_reversed ? (
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] text-muted">
                  REVERSED
                </span>
              ) : canCreateJournal && je.source_type !== "REVERSAL" ? (
                <button
                  type="button"
                  onClick={() => setReversingId(reversingId === je.id ? null : je.id)}
                  className="rounded-lg border border-line-strong px-2.5 py-1 text-[11px] font-medium text-ink"
                >
                  Append Reversal
                </button>
              ) : null}
            </div>
          </div>
          {reversingId === je.id ? (
            <div className="mt-2 flex flex-wrap gap-2 rounded-xl border border-line bg-bg/60 p-2.5">
              <input
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Audit reason for reversal (min 5 chars)..."
                className="flex-1 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmReverse(je.id)}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
              >
                Post Append-Only Reversal
              </button>
            </div>
          ) : null}
          <div className="mt-2 space-y-1 text-xs">
            {je.lines.map((line) => (
              <div
                key={line.id}
                className="flex justify-between gap-2 rounded bg-bg/50 px-3 py-1 font-mono text-[11px]"
              >
                <span className="text-ink">
                  {line.coa_code} {line.coa_name}
                </span>
                <span>
                  {line.debit > 0 ? `DR ${formatIdr(line.debit)}` : ""}
                  {line.credit > 0 ? `CR ${formatIdr(line.credit)}` : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
