"use client";

import type { JournalEntryDetailDto } from "@japra/api-contract";
import { X } from "lucide-react";
import type { Ref } from "react";
import { JournalReversePanel } from "@/components/erp/finance/journals/JournalReversePanel";
import { ErpSplitCollapsibleSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface JournalDetailReverseSectionProps {
  entry: JournalEntryDetailDto;
  open: boolean;
  sectionRef?: Ref<HTMLElement>;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string, postingDate?: string) => Promise<void>;
}

/**
 * Quiet Luxury collapsible append-only reversal section rendered inline on /finance/journals/[id].
 */
export function JournalDetailReverseSection({
  entry,
  open,
  sectionRef,
  submitting,
  onClose,
  onConfirm,
}: JournalDetailReverseSectionProps) {
  return (
    <ErpSplitCollapsibleSection
      open={open}
      id="journal-reverse-section"
      sectionRef={sectionRef}
      className="scroll-mt-24"
      title="Append Contra Reversal"
      description={`Create an immutable contra journal reversing ${entry.journal_number}.`}
      actions={
        <ErpButton
          type="button"
          variant="ghost"
          size="sm"
          rounded="lg"
          disabled={submitting}
          onClick={onClose}
          className="gap-1 text-muted hover:text-ink"
        >
          <X className="size-3.5" aria-hidden />
          <span>Close</span>
        </ErpButton>
      }
    >
      <JournalReversePanel
        variant="sheet"
        journalId={entry.id}
        journalNumber={entry.journal_number}
        submitting={submitting}
        onCancel={onClose}
        onConfirm={onConfirm}
      />
    </ErpSplitCollapsibleSection>
  );
}
