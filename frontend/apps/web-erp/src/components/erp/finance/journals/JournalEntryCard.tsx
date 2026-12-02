"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface JournalEntryCardProps {
  entry: JournalEntryDto;
  canCreateJournal: boolean;
  submitting: boolean;
  isReversing: boolean;
  reverseReason: string;
  onToggleReverse: () => void;
  onReverseReasonChange: (value: string) => void;
  onConfirmReverse: (journalId: string) => Promise<void>;
}

/**
 * Displays a single posted General Ledger journal entry with append-only reversal controls.
 */
export function JournalEntryCard({
  entry,
  canCreateJournal,
  submitting,
  isReversing,
  reverseReason,
  onToggleReverse,
  onReverseReasonChange,
  onConfirmReverse,
}: JournalEntryCardProps) {
  return (
    <ErpDocumentCard
      documentNumber={`${entry.journal_number} · ${formatEnumLabel(entry.source_type)}`}
      subtitle={entry.description}
      meta={`${entry.posting_date} · ${entry.branch_name}${entry.reversal_of_journal_id ? " · Append-Only Reversal" : ""}`}
      headerRight={
        <div className="flex items-center gap-2">
          {entry.is_reversed ? (
            <ErpStatusBadge
              tone="surface"
              mono={false}
              className="text-[10.5px] font-medium text-muted"
            >
              Reversed
            </ErpStatusBadge>
          ) : canCreateJournal && entry.source_type !== "REVERSAL" ? (
            <ErpButton
              variant="secondary"
              size="sm"
              onClick={onToggleReverse}
              className="bg-transparent px-2.5 py-1 text-[11px]"
            >
              Append Reversal
            </ErpButton>
          ) : null}
        </div>
      }
    >
      {isReversing ? (
        <div className="flex flex-wrap gap-2.5 rounded-xl border border-line bg-bg/60 p-3.5">
          <ErpInput
            noMargin
            sizeVariant="compact"
            aria-label="Audit reason for reversal"
            value={reverseReason}
            onChange={(e) => onReverseReasonChange(e.target.value)}
            placeholder="Audit reason for reversal (min 5 chars)..."
            className="min-w-0 flex-1 bg-surface text-xs"
          />
          <ErpButton
            size="sm"
            disabled={submitting}
            onClick={() => void onConfirmReverse(entry.id)}
            className="px-3 py-1.5"
          >
            Post Append-Only Reversal
          </ErpButton>
        </div>
      ) : null}
      {entry.lines.map((line) => (
        <ErpDocumentCardLineRow
          key={line.id}
          sku={line.coa_code}
          name={line.coa_name}
          metrics={line.debit > 0 ? `DR ${formatIdr(line.debit)}` : `CR ${formatIdr(line.credit)}`}
        />
      ))}
    </ErpDocumentCard>
  );
}
