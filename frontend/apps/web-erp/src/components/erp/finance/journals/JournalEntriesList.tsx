"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { JournalEntryCard } from "@/components/erp/finance/journals/JournalEntryCard";
import { JournalReverseModal } from "@/components/erp/finance/journals/JournalReverseModal";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface JournalEntriesListProps {
  entries: JournalEntryDto[];
  canCreateJournal: boolean;
  submitting: boolean;
  reverseError?: string | null;
  onClearReverseError?: () => void;
  onReverse: (journalId: string, reason: string, postingDate?: string) => Promise<boolean>;
}

export function JournalEntriesList({
  entries,
  canCreateJournal,
  submitting,
  reverseError = null,
  onClearReverseError,
  onReverse,
}: JournalEntriesListProps) {
  const reverseTarget = useOverlayTarget<JournalEntryDto>();

  function handleOpenReverse(entry: JournalEntryDto) {
    onClearReverseError?.();
    reverseTarget.openWith(entry);
  }

  function handleCloseReverse() {
    onClearReverseError?.();
    reverseTarget.close();
  }

  if (entries.length === 0) {
    return <ErpStatusBox message="No posted journal entries found." />;
  }

  return (
    <>
      <div className="space-y-3">
        {entries.map((je) => (
          <JournalEntryCard
            key={je.id}
            entry={je}
            canCreateJournal={canCreateJournal}
            submitting={submitting}
            onOpenReverseModal={handleOpenReverse}
          />
        ))}
      </div>

      <JournalReverseModal
        entry={reverseTarget.target}
        submitting={submitting}
        errorMessage={reverseError}
        onClose={handleCloseReverse}
        onConfirm={async (journalId, reason, postingDate) => {
          const ok = await onReverse(journalId, reason, postingDate);
          if (ok) {
            reverseTarget.close();
          }
        }}
      />
    </>
  );
}
