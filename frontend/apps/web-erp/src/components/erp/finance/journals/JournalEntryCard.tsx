"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface JournalEntryCardProps {
  entry: JournalEntryDto;
  canCreateJournal: boolean;
  submitting: boolean;
  onOpenReverseModal: (entry: JournalEntryDto) => void;
}

export function JournalEntryCard({
  entry,
  canCreateJournal,
  submitting,
  onOpenReverseModal,
}: JournalEntryCardProps) {
  const totalDebit = entry.lines.reduce((acc, l) => acc + l.debit, 0);
  const canReverse = canCreateJournal && !entry.is_reversed && entry.source_type !== "REVERSAL";
  const detailHref = `/finance/journals/${entry.id}`;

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
        <Link href={detailHref} className="hover:underline">
          {entry.journal_number}
        </Link>
      }
      badges={
        <>
          <ErpStatusBadge tone="sky" mono={false}>
            {formatEnumLabel(entry.source_type)}
          </ErpStatusBadge>
          {entry.is_reversed ? (
            <ErpStatusBadge tone="surface" mono={false}>
              Reversed
            </ErpStatusBadge>
          ) : entry.source_type === "REVERSAL" ? (
            <ErpStatusBadge tone="warning" mono={false}>
              Contra Reversal
            </ErpStatusBadge>
          ) : (
            <ErpStatusBadge tone="mint" mono={false}>
              {formatEnumLabel(entry.status)}
            </ErpStatusBadge>
          )}
        </>
      }
      subtitle={entry.description ?? "General Ledger Posting"}
      meta={`${formatDateId(entry.posting_date)} · ${entry.branch_name ?? "Branch"}${entry.created_by_name ? ` · By ${entry.created_by_name}` : ""}`}
      totalAmount={formatIdr(totalDebit)}
      breakdown="DR = CR"
      summarySlot={`${entry.lines.length} ${entry.lines.length === 1 ? "line" : "lines"} · Balanced ${formatIdr(totalDebit)}`}
      quickActions={quickActions}
      quickActionsAriaLabel={`Actions for journal ${entry.journal_number}`}
      detailHref={detailHref}
    />
  );
}
