"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { JournalReversePanel } from "@/components/erp/finance/journals/JournalReversePanel";
import {
  buildJournalMetaItems,
  JournalDetailLinesCard,
  JournalDetailSidebar,
} from "@/components/erp/finance/journals/detail/JournalDetailContent";
import { useJournalDetail } from "@/components/erp/finance/journals/detail/useJournalDetail";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpButton, ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export function JournalDetailWorkspace({ journalId }: { journalId: string }) {
  const {
    data: entry,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    canCreateJournal,
    handleReverse,
  } = useJournalDetail(journalId);

  const [showReverseForm, setShowReverseForm] = useState(false);

  const canReverse =
    Boolean(entry) &&
    canCreateJournal &&
    !entry?.is_reversed &&
    entry?.source_type !== "REVERSAL";

  return (
    <ErpDocumentDetailShell
      backHref="/finance/journals"
      backLabel="Back to Journals & GL"
      icon="finance"
      title={entry ? entry.journal_number : "Journal Entry Details"}
      statusBadge={
        entry ? (
          <ErpStatusBadge
            tone={entry.is_reversed ? "surface" : entry.source_type === "REVERSAL" ? "warning" : "mint"}
            mono={false}
          >
            {entry.is_reversed ? "Reversed" : formatEnumLabel(entry.status)}
          </ErpStatusBadge>
        ) : undefined
      }
      subtitle={entry ? `${formatEnumLabel(entry.source_type)} · ${entry.branch_name ?? "Branch"}` : undefined}
      headerActions={
        canReverse ? (
          <ErpButton
            type="button"
            variant={showReverseForm ? "secondary" : "cta"}
            size="sm"
            rounded="lg"
            disabled={submitting}
            onClick={() => setShowReverseForm((prev) => !prev)}
            className="gap-1.5"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            <span>{showReverseForm ? "Hide Reversal Form" : "Append Reversal"}</span>
          </ErpButton>
        ) : null
      }
      loading={loading}
      notFound={notFound}
      errorMessage={feedback.errorMessage}
      notice={feedback.notice}
      blockPayload={feedback.blockPayload}
      onDismissBlock={() => feedback.setBlockPayload(null)}
      onRetry={() => {
        void reload();
      }}
      traceSlot={entry ? <ErpDocumentTraceWidget trace={entry.trace} /> : null}
      metadataItems={entry ? buildJournalMetaItems(entry) : []}
      sidebar={entry ? <JournalDetailSidebar entry={entry} /> : null}
    >
      {entry ? (
        <div className="space-y-4">
          {showReverseForm && canReverse ? (
            <ErpFormSectionCard
              icon={RotateCcw}
              title={`Append Contra Reversal · ${entry.journal_number}`}
              headerBorder={false}
            >
              <div className="mt-3">
                <JournalReversePanel
                  journalId={entry.id}
                  journalNumber={entry.journal_number}
                  submitting={submitting}
                  onCancel={() => setShowReverseForm(false)}
                  onConfirm={async (reason, postingDate) => {
                    const ok = await handleReverse(reason, postingDate);
                    if (ok) setShowReverseForm(false);
                  }}
                />
              </div>
            </ErpFormSectionCard>
          ) : null}

          <JournalDetailLinesCard entry={entry} />
        </div>
      ) : null}
    </ErpDocumentDetailShell>
  );
}
