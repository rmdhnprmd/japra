"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { JournalReversePanel } from "@/components/erp/finance/journals/JournalReversePanel";
import { ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalChrome";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";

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
    <ErpModal
      open={Boolean(entry)}
      onClose={onClose}
      ariaLabel={entry ? `Reverse journal ${entry.journal_number}` : "Reverse journal"}
      panelClassName="w-full max-w-lg"
    >
      {entry ? (
        <ErpModalFrame
          title={`Append Reversal · ${entry.journal_number}`}
          onClose={onClose}
          closeDisabled={submitting}
        >
          <div className="mt-4">
            <JournalReversePanel
              journalId={entry.id}
              journalNumber={entry.journal_number}
              submitting={submitting}
              errorMessage={errorMessage}
              onCancel={onClose}
              onConfirm={(reason, postingDate) => onConfirm(entry.id, reason, postingDate)}
            />
          </div>
        </ErpModalFrame>
      ) : null}
    </ErpModal>
  );
}
