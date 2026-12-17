"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { JournalReversePanel } from "@/components/erp/finance/journals/JournalReversePanel";
import { ErpCodeBadge, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";

interface JournalReverseModalProps {
  entry: JournalEntryDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (journalId: string, reason: string, postingDate?: string) => Promise<void>;
}

export function JournalReverseModal({
  entry,
  submitting,
  errorMessage = null,
  onClose,
  onConfirm,
}: JournalReverseModalProps) {
  return (
    <ErpSheetModal
      open={Boolean(entry)}
      onClose={onClose}
      titleId="journal-reverse-modal-title"
      title="Append Reversal"
      titleBadge={entry ? <ErpCodeBadge code={entry.journal_number} /> : undefined}
      closeDisabled={submitting}
      panelClassName="w-full max-w-lg"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      hideFooter
    >
      {entry ? (
        <JournalReversePanel
          journalId={entry.id}
          journalNumber={entry.journal_number}
          submitting={submitting}
          errorMessage={errorMessage}
          onCancel={onClose}
          onConfirm={(reason, postingDate) => onConfirm(entry.id, reason, postingDate)}
        />
      ) : null}
    </ErpSheetModal>
  );
}
