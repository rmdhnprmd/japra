"use client";

import type { JournalEntryDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { getJournalMeta, pluralize } from "@/components/erp/finance/journals/journalUtils";
import {
  getJournalStatusMeta,
  JOURNAL_SOURCE_TONES,
} from "@/components/erp/finance/shared/financeStatusTones";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";

interface JournalEntryTableRowProps {
  entry: JournalEntryDto;
  canCreateJournal: boolean;
  submitting: boolean;
  onOpenReverseModal: (entry: JournalEntryDto) => void;
}

/**
 * Desktop ledger row for a posted General Ledger journal entry.
 */
export function JournalEntryTableRow({
  entry,
  canCreateJournal,
  submitting,
  onOpenReverseModal,
}: JournalEntryTableRowProps) {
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

  const originMeta = [
    entry.branch_name,
    entry.created_by_name ? `By ${entry.created_by_name}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <tr className="transition-colors duration-150 hover:bg-surface-2/40">
      <td className="py-3.5 pl-4 pr-3 align-middle">
        <Link
          href={meta.detailHref}
          className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
        >
          {entry.journal_number}
        </Link>
        <p className="mt-0.5 max-w-[20rem] truncate text-xs text-muted">
          {entry.description ?? "General ledger posting"}
        </p>
      </td>

      <td className="px-3 py-3.5 align-middle">
        <span className="whitespace-nowrap text-xs text-ink/85">
          {formatDateId(entry.posting_date)}
        </span>
        {originMeta ? (
          <p className="mt-0.5 max-w-[14rem] truncate text-[11.5px] text-muted">
            {originMeta}
          </p>
        ) : null}
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 align-middle">
        <ErpStatusBadge
          tone={JOURNAL_SOURCE_TONES[entry.source_type] ?? "surface"}
          mono={false}
        >
          {formatEnumLabel(entry.source_type)}
        </ErpStatusBadge>
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 align-middle text-xs tabular-nums text-muted">
        {pluralize(meta.lineCount, "line")}
      </td>

      <td
        className={cn(
          "whitespace-nowrap px-3 py-3.5 text-right align-middle font-mono text-[12.5px] font-semibold tabular-nums",
          entry.is_reversed ? "text-muted" : "text-ink",
        )}
      >
        {formatIdr(meta.totalDebit)}
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle">
        <ErpStatusBadge tone={statusMeta.tone} mono={false}>
          {statusMeta.label}
        </ErpStatusBadge>
      </td>

      <td className="w-12 whitespace-nowrap py-3.5 pl-2 pr-4 text-right align-middle">
        {quickActions.length > 0 ? (
          <ErpRowActionMenu
            ariaLabel={`Actions for journal ${entry.journal_number}`}
            items={quickActions}
            disabled={submitting}
          />
        ) : null}
      </td>
    </tr>
  );
}
