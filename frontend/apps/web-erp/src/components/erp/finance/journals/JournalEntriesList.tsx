"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { useState } from "react";
import { JournalEntryCard } from "@/components/erp/finance/journals/JournalEntryCard";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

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
        <JournalEntryCard
          key={je.id}
          entry={je}
          canCreateJournal={canCreateJournal}
          submitting={submitting}
          isReversing={reversingId === je.id}
          reverseReason={reverseReason}
          onToggleReverse={() => setReversingId(reversingId === je.id ? null : je.id)}
          onReverseReasonChange={setReverseReason}
          onConfirmReverse={handleConfirmReverse}
        />
      ))}
    </div>
  );
}
