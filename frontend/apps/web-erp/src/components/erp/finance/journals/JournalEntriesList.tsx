"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { BookOpen, Plus } from "lucide-react";
import { JournalEntryCard } from "@/components/erp/finance/journals/JournalEntryCard";
import { JournalEntryTableRow } from "@/components/erp/finance/journals/JournalEntryTableRow";
import { JournalReverseModal } from "@/components/erp/finance/journals/JournalReverseModal";
import { JOURNAL_ROUTES } from "@/components/erp/finance/journals/journalUtils";
import {
  ErpButton,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";

const COLUMNS: ReadonlyArray<{
  key: string;
  label: string;
  align?: "right";
}> = [
  { key: "journal", label: "Journal" },
  { key: "date", label: "Posting date" },
  { key: "source", label: "Source" },
  { key: "lines", label: "Lines" },
  { key: "amount", label: "Amount", align: "right" },
  { key: "status", label: "Status", align: "right" },
  { key: "actions", label: "", align: "right" },
];

interface JournalEntriesListProps {
  entries: JournalEntryDto[];
  isFiltered?: boolean;
  canCreateJournal: boolean;
  submitting: boolean;
  reverseError?: string | null;
  onClearReverseError?: () => void;
  onResetFilters?: () => void;
  onReverse: (
    journalId: string,
    reason: string,
    postingDate?: string,
  ) => Promise<boolean>;
}

/**
 * Responsive journal entries register: compact cards below `lg` with standalone
 * pagination, and a sticky-header ledger table (`ErpTableShell`) on desktop.
 */
export function JournalEntriesList({
  entries,
  isFiltered = false,
  canCreateJournal,
  submitting,
  reverseError = null,
  onClearReverseError,
  onResetFilters,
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
    return (
      <ErpEmptyState
        icon={BookOpen}
        title={isFiltered ? "No matching journal entries" : "No journal entries yet"}
        description={
          isFiltered
            ? "Try adjusting your search query, source filter, or status scope."
            : "Ledger postings appear automatically from operational transactions, or you can submit a balanced manual journal for approval."
        }
        actions={
          isFiltered && onResetFilters ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onResetFilters}
            >
              Clear filters
            </ErpButton>
          ) : !isFiltered && canCreateJournal ? (
            <ErpLinkButton href={JOURNAL_ROUTES.create} variant="secondary">
              <Plus className="size-3.5" aria-hidden />
              <span>Manual Journal</span>
            </ErpLinkButton>
          ) : undefined
        }
      />
    );
  }

  return (
    <>
      <div className="space-y-3 lg:hidden">
        {entries.map((je) => (
          <JournalEntryCard
            key={je.id}
            entry={je}
            canCreateJournal={canCreateJournal}
            submitting={submitting}
            onOpenReverseModal={handleOpenReverse}
          />
        ))}
        <ErpAttachedPagination className="mt-4 lg:hidden" />
      </div>

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[880px] border-collapse"
        head={
          <tr>
            {COLUMNS.map((col, idx) => (
              <th
                key={col.key}
                scope="col"
                className={cn(
                  "whitespace-nowrap py-3",
                  col.align === "right" ? "text-right" : "text-left",
                  idx === 0
                    ? "pl-4 pr-3"
                    : idx === COLUMNS.length - 1
                      ? "w-12 pl-2 pr-4"
                      : "px-3",
                )}
              >
                {col.label || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        }
      >
        {entries.map((je) => (
          <JournalEntryTableRow
            key={je.id}
            entry={je}
            canCreateJournal={canCreateJournal}
            submitting={submitting}
            onOpenReverseModal={handleOpenReverse}
          />
        ))}
      </ErpTableShell>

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
