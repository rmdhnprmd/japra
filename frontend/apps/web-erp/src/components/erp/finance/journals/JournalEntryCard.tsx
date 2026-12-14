"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { getJournalMeta, pluralize } from "@/components/erp/finance/journals/journalUtils";
import {
  getJournalStatusMeta,
  JOURNAL_SOURCE_TONES,
} from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";

interface JournalEntryCardProps {
  entry: JournalEntryDto;
  canCreateJournal: boolean;
  submitting: boolean;
  onOpenReverseModal: (entry: JournalEntryDto) => void;
}

/**
 * Compact journal entry card used below the `lg` breakpoint.
 */
export function JournalEntryCard({
  entry,
  canCreateJournal,
  submitting,
  onOpenReverseModal,
}: JournalEntryCardProps) {
  const meta = getJournalMeta(entry);
  const statusMeta = getJournalStatusMeta(entry);
  const canReverse = canCreateJournal && meta.canReverse;

  const quickActions: ErpRowActionItem[] = canReverse
    ? [
        {
          id: "append-reversal",
          label: "Append Reversal",
          icon: RotateCcw,
          tone: "danger",
          disabled: submitting,
          onSelect: () => onOpenReverseModal(entry),
        },
      ]
    : [];

  return (
    <ErpDocumentCard
      documentNumber={
        <Link
          href={meta.detailHref}
          className="text-ink underline-offset-4 hover:underline"
        >
          {entry.journal_number}
        </Link>
      }
      badges={
        <>
          <ErpStatusBadge
            tone={JOURNAL_SOURCE_TONES[entry.source_type] ?? "surface"}
            mono={false}
          >
            {formatEnumLabel(entry.source_type)}
          </ErpStatusBadge>
          <ErpStatusBadge tone={statusMeta.tone} mono={false}>
            {statusMeta.label}
          </ErpStatusBadge>
        </>
      }
      subtitle={entry.description ?? "General ledger posting"}
      meta={`${formatDateId(entry.posting_date)} · ${entry.branch_name ?? "Branch"}${entry.created_by_name ? ` · By ${entry.created_by_name}` : ""}`}
      totalAmount={formatIdr(meta.totalDebit)}
      breakdown="DR = CR"
      summarySlot={`${pluralize(meta.lineCount, "line")} · Balanced ${formatIdr(meta.totalDebit)}`}
      quickActions={quickActions}
      quickActionsAriaLabel={`Actions for journal ${entry.journal_number}`}
      detailHref={meta.detailHref}
    />
  );
}
