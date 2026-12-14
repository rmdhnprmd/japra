"use client";

import type { JournalEntryDetailDto } from "@japra/api-contract";
import type { JournalDetailLineSummary } from "@/components/erp/finance/journals/detail/journalDetailUtils";
import { pluralize } from "@/components/erp/finance/journals/journalUtils";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailNotesBlock } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface JournalDetailLinesSectionProps {
  entry: JournalEntryDetailDto;
  lineSummary: JournalDetailLineSummary;
}

/**
 * Double-entry debit/credit journal lines section with mobile cards,
 * desktop ledger table, totals footer, and optional extended narration.
 */
export function JournalDetailLinesSection({
  entry,
  lineSummary,
}: JournalDetailLinesSectionProps) {
  const trimmedDescription = entry.description?.trim() ?? "";
  const showFullNarration =
    trimmedDescription.length > 80 || trimmedDescription.includes("\n");

  return (
    <ErpSplitFormSection
      title="Journal Lines"
      description="Balanced double-entry debit and credit postings in the General Ledger."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {pluralize(entry.lines.length, "line")} · {lineSummary.debitLineCount} Dr /{" "}
          {lineSummary.creditLineCount} Cr
        </span>
      }
    >
      {/* Mobile journal line cards */}
      <div className="space-y-2.5 sm:hidden">
        {entry.lines.length === 0 ? (
          <p className="text-xs text-muted">No lines attached to this journal entry.</p>
        ) : (
          entry.lines.map((line) => (
            <div
              key={line.id}
              className="rounded-xl border border-line bg-surface p-3.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium text-ink">
                  <span className="font-mono text-accent">{line.coa_code}</span>{" "}
                  {line.coa_name}
                </p>
                {line.account_type ? (
                  <p className="mt-0.5 text-[11px] text-muted">
                    {formatEnumLabel(line.account_type)}
                  </p>
                ) : null}
                {line.memo ? (
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">
                    {line.memo}
                  </p>
                ) : null}
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-3 border-t border-line/70 pt-2.5">
                <div>
                  <span className="text-[11px] text-muted">Debit</span>
                  <p
                    className={cn(
                      "mt-0.5 font-mono font-semibold tabular-nums",
                      line.debit > 0 ? "text-ink" : "text-muted",
                    )}
                  >
                    {line.debit > 0 ? formatIdr(line.debit) : "—"}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-muted">Credit</span>
                  <p
                    className={cn(
                      "mt-0.5 font-mono font-semibold tabular-nums",
                      line.credit > 0 ? "text-[var(--tint-ink-mint)]" : "text-muted",
                    )}
                  >
                    {line.credit > 0 ? formatIdr(line.credit) : "—"}
                  </p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop double-entry ledger table */}
      <ErpTableShell
        className="hidden sm:block"
        isEmpty={entry.lines.length === 0}
        emptyMessage="No lines attached to this journal entry."
        head={
          <tr>
            <th className="px-4 py-2.5">Account (COA)</th>
            <th className="px-4 py-2.5">Memo</th>
            <th className="px-4 py-2.5 text-right">Debit</th>
            <th className="px-4 py-2.5 text-right">Credit</th>
          </tr>
        }
        foot={
          entry.lines.length > 0 ? (
            <tr>
              <td colSpan={2} className="px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px] font-medium">
                  <span className="text-ink">Totals</span>
                  <span
                    className={
                      lineSummary.isBalanced
                        ? "text-[var(--tint-ink-mint)]"
                        : "text-danger"
                    }
                  >
                    {lineSummary.isBalanced ? "· Balanced" : "· Out of balance"}
                  </span>
                </div>
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-ink">
                {formatIdr(entry.total_debit)}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[var(--tint-ink-mint)]">
                {formatIdr(entry.total_credit)}
              </td>
            </tr>
          ) : null
        }
      >
        {entry.lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <p className="font-medium text-ink">
                <span className="font-mono text-accent">{line.coa_code}</span>{" "}
                {line.coa_name}
              </p>
              {line.account_type ? (
                <p className="mt-0.5 text-[11px] text-muted">
                  {formatEnumLabel(line.account_type)}
                </p>
              ) : null}
            </td>
            <td className="px-4 py-3 text-xs text-muted">{line.memo ?? "—"}</td>
            <td
              className={cn(
                "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums",
                line.debit > 0 ? "font-medium text-ink" : "text-muted",
              )}
            >
              {line.debit > 0 ? formatIdr(line.debit) : "—"}
            </td>
            <td
              className={cn(
                "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums",
                line.credit > 0
                  ? "font-medium text-[var(--tint-ink-mint)]"
                  : "text-muted",
              )}
            >
              {line.credit > 0 ? formatIdr(line.credit) : "—"}
            </td>
          </tr>
        ))}
      </ErpTableShell>

      {showFullNarration ? (
        <ErpDetailNotesBlock
          title="Journal Narration"
          notes={trimmedDescription}
        />
      ) : null}
    </ErpSplitFormSection>
  );
}
