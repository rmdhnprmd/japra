"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { formatSignedIdr } from "@/components/erp/finance/cash-bank/bankReconciliationFormUtils";
import { pluralize } from "@/components/erp/finance/cash-bank/cashBankUtils";
import type { BankReconciliationLineStats } from "@/components/erp/finance/cash-bank/detail/useBankReconciliationDetail";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailNotesBlock } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import {
  ErpButton,
  ErpCheckbox,
  ErpCheckboxField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface BankReconciliationDetailLinesSectionProps {
  rec: BankReconciliationDetailDto;
  lineStats: BankReconciliationLineStats;
  isMatchable: boolean;
  hasVariance: boolean;
  canMutate: boolean;
  submitting: boolean;
  selectedIds: string[];
  createAdj: boolean;
  adjNotes: string;
  allUnmatchedSelected: boolean;
  someUnmatchedSelected: boolean;
  canSubmitMatch: boolean;
  onToggleLine: (lineId: string) => void;
  onToggleAllUnmatched: () => void;
  onCreateAdjChange: (checked: boolean) => void;
  onAdjNotesChange: (value: string) => void;
  onSubmitMatch: () => Promise<void>;
}

function StatementLineMatchStatus({
  line,
}: {
  line: BankReconciliationDetailDto["lines"][number];
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      {line.is_matched ? (
        <ErpStatusBadge tone="sky" mono={false} className="px-2 py-0.5 text-[10px]">
          Matched
        </ErpStatusBadge>
      ) : (
        <span className="text-xs text-muted">Unmatched</span>
      )}
      {line.matched_journal_entry_id ? (
        <Link
          href={`/finance/journals/${line.matched_journal_entry_id}`}
          className="inline-flex items-center gap-0.5 font-mono text-[11px] font-medium text-accent transition hover:underline"
        >
          <span>
            {line.matched_journal_number ?? line.matched_journal_entry_id.slice(0, 8)}
          </span>
          <ArrowUpRight className="size-3" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Statement lines breakdown table, mobile card list, inline variance/matching controls,
 * and reconciliation notes inside the Quiet Luxury split canvas.
 */
export function BankReconciliationDetailLinesSection({
  rec,
  lineStats,
  isMatchable,
  hasVariance,
  canMutate,
  submitting,
  selectedIds,
  createAdj,
  adjNotes,
  allUnmatchedSelected,
  someUnmatchedSelected,
  canSubmitMatch,
  onToggleLine,
  onToggleAllUnmatched,
  onCreateAdjChange,
  onAdjNotesChange,
  onSubmitMatch,
}: BankReconciliationDetailLinesSectionProps) {
  const showSelectionControls = isMatchable && canMutate;
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someUnmatchedSelected;
    }
  }, [someUnmatchedSelected]);

  return (
    <ErpSplitFormSection
      title="Statement Lines"
      description={
        isMatchable
          ? "Select statement lines that correspond to ledger entries, then reconcile or escalate any variance."
          : "Imported bank statement lines and their verified ledger match status."
      }
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {pluralize(rec.lines.length, "line")} · {rec.matched_count} matched
        </span>
      }
    >
      {/* Mobile statement cards */}
      <div className="space-y-2.5 sm:hidden">
        {rec.lines.length === 0 ? (
          <p className="text-xs text-muted">No statement lines attached to this reconciliation.</p>
        ) : (
          rec.lines.map((line) => {
            const checked = line.is_matched || selectedIds.includes(line.id);
            return (
              <div
                key={line.id}
                className="rounded-xl border border-line bg-surface p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    {showSelectionControls ? (
                      <ErpCheckbox
                        id={`rec-mobile-line-check-${line.id}`}
                        name={`mobile_matched_line_${line.id}`}
                        checked={checked}
                        disabled={line.is_matched || submitting}
                        onChange={() => onToggleLine(line.id)}
                        aria-label={`Select ${line.description}`}
                        className="mt-0.5 size-3.5 shrink-0"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <div className="font-medium text-ink">{line.description}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                        <span>{formatDateId(line.line_date)}</span>
                        {line.reference_no ? <span>Ref {line.reference_no}</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono font-semibold tabular-nums text-ink">
                    {formatIdr(line.amount)}
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2">
                  <ErpStatusBadge
                    tone={line.direction === "CREDIT" ? "mint" : "peach"}
                    className="px-2 py-0.5 text-[10px]"
                  >
                    {formatEnumLabel(line.direction)}
                  </ErpStatusBadge>
                  <StatementLineMatchStatus line={line} />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop statement table */}
      <ErpTableShell
        className="hidden sm:block"
        isEmpty={rec.lines.length === 0}
        emptyMessage="No statement lines attached to this reconciliation."
        head={
          <tr>
            {showSelectionControls ? (
              <th className="w-10 px-4 py-2.5">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allUnmatchedSelected}
                  disabled={lineStats.unmatchedCount === 0 || submitting}
                  onChange={onToggleAllUnmatched}
                  aria-label="Select all unmatched statement lines"
                  className="size-3.5 rounded border-line-strong accent-accent disabled:opacity-60"
                />
              </th>
            ) : null}
            <th className="px-4 py-2.5">Date</th>
            <th className="px-4 py-2.5">Description</th>
            <th className="px-4 py-2.5">Direction</th>
            <th className="px-4 py-2.5">Match &amp; GL</th>
            <th className="px-4 py-2.5 text-right">Amount</th>
          </tr>
        }
        foot={
          rec.lines.length > 0 ? (
            <tr>
              <td
                colSpan={showSelectionControls ? 6 : 5}
                className="px-4 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11.5px] font-medium tabular-nums">
                  <div className="flex flex-wrap items-center gap-4 text-muted">
                    <span>
                      Credits{" "}
                      <span className="text-[var(--tint-ink-mint)]">
                        +{formatIdr(lineStats.totalCredit)}
                      </span>
                    </span>
                    <span>
                      Debits{" "}
                      <span className="text-ink">
                        −{formatIdr(lineStats.totalDebit)}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted">Net Movement</span>
                    <span className="font-semibold text-ink">
                      {formatSignedIdr(lineStats.netMovement)}
                    </span>
                  </div>
                </div>
              </td>
            </tr>
          ) : null
        }
      >
        {rec.lines.map((line) => {
          const checked = line.is_matched || selectedIds.includes(line.id);
          return (
            <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
              {showSelectionControls ? (
                <td className="px-4 py-3">
                  <ErpCheckbox
                    id={`rec-line-check-${line.id}`}
                    name={`matched_line_${line.id}`}
                    checked={checked}
                    disabled={line.is_matched || submitting}
                    onChange={() => onToggleLine(line.id)}
                    aria-label={`Select ${line.description}`}
                    className="size-3.5"
                  />
                </td>
              ) : null}
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-muted">
                {formatDateId(line.line_date)}
              </td>
              <td className="px-4 py-3">
                <div className="font-medium text-ink">{line.description}</div>
                {line.reference_no ? (
                  <div className="mt-0.5 font-mono text-[11px] text-muted">
                    Ref {line.reference_no}
                  </div>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <ErpStatusBadge
                  tone={line.direction === "CREDIT" ? "mint" : "peach"}
                  className="px-2 py-0.5 text-[10px]"
                >
                  {formatEnumLabel(line.direction)}
                </ErpStatusBadge>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <StatementLineMatchStatus line={line} />
              </td>
              <td
                className={cn(
                  "whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums",
                  line.direction === "CREDIT"
                    ? "text-[var(--tint-ink-mint)]"
                    : "text-ink",
                )}
              >
                {formatIdr(line.amount)}
              </td>
            </tr>
          );
        })}
      </ErpTableShell>

      {/* Inline matching & variance adjustment footer */}
      {showSelectionControls ? (
        <div className="mt-5 space-y-4 border-t border-line/80 pt-5 text-xs">
          {hasVariance ? (
            <div className="space-y-2.5">
              <ErpCheckboxField
                id={`rec-create-adj-${rec.id}`}
                name="create_adjustment"
                checked={createAdj}
                disabled={submitting}
                onChange={(e) => onCreateAdjChange(e.target.checked)}
                className="size-3.5"
                label={`Create adjustment entry for ${formatSignedIdr(rec.difference_amount)} variance (routes to Approval Inbox)`}
              />
              {createAdj ? (
                <ErpInput
                  id={`rec-adj-notes-${rec.id}`}
                  name="adjustment_notes"
                  noMargin
                  aria-label="Adjustment notes"
                  value={adjNotes}
                  disabled={submitting}
                  onChange={(e) => onAdjNotesChange(e.target.value)}
                  placeholder="Adjustment notes..."
                  className={ERP_SPLIT_INPUT_CLASS}
                />
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11.5px] tabular-nums text-muted">
              {lineStats.unmatchedCount > 0
                ? `${selectedIds.length} of ${lineStats.unmatchedCount} unmatched selected`
                : "All lines matched"}
            </span>
            <ErpButton
              type="button"
              size="md"
              rounded="xl"
              variant="cta"
              disabled={!canSubmitMatch}
              onClick={() => void onSubmitMatch()}
            >
              {submitting
                ? "Submitting..."
                : hasVariance
                  ? "Match & Escalate Adjustment"
                  : "Match & Reconcile"}
            </ErpButton>
          </div>
        </div>
      ) : null}

      <ErpDetailNotesBlock title="Reconciliation Notes" notes={rec.notes} />
    </ErpSplitFormSection>
  );
}
