"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import { Scale } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  ErpButton,
  ErpCheckbox,
  ErpCheckboxField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export interface BankReconciliationMatchOptions {
  matchedLineIds: string[];
  createAdjustmentForDiff: boolean;
  adjustmentNotes: string;
}

interface BankStatementLinesPanelProps {
  reconciliation: BankReconciliationDetailDto;
  canMutate: boolean;
  submitting: boolean;
  onCompleteMatch: (options: BankReconciliationMatchOptions) => Promise<void>;
}

/**
 * Interactive statement line matching panel for IN_PROGRESS/DRAFT reconciliations,
 * and read-only line + linked GL journal audit view for PENDING_APPROVAL/RECONCILED records.
 */
export function BankStatementLinesPanel({
  reconciliation: rec,
  canMutate,
  submitting,
  onCompleteMatch,
}: BankStatementLinesPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    rec.lines.filter((line) => !line.is_matched).map((line) => line.id),
  );
  const [createAdj, setCreateAdj] = useState(() => Math.abs(rec.difference_amount) >= 0.01);
  const [adjNotes, setAdjNotes] = useState(
    `Bank statement adjustment ${rec.reconciliation_number}`,
  );

  const isMatchable = rec.status === "IN_PROGRESS" || rec.status === "DRAFT";
  const hasVariance = Math.abs(rec.difference_amount) >= 0.01;

  function toggleLine(lineId: string) {
    setSelectedIds((prev) =>
      prev.includes(lineId) ? prev.filter((id) => id !== lineId) : [...prev, lineId],
    );
  }

  return (
    <ErpFormSectionCard
      icon={Scale}
      title={`Statement Lines (${rec.lines.length})`}
      description={
        isMatchable
          ? "Check statement lines that match ledger entries and finalize or escalate variance."
          : "Imported bank statement lines and their reconciliation match state."
      }
      headerBorder={false}
    >
      <div className="mt-3 space-y-3">
        {rec.lines.length === 0 ? (
          <p className="text-xs text-muted">No statement lines attached to this reconciliation.</p>
        ) : (
          <div className="space-y-2">
            {rec.lines.map((line) => {
              const checked = line.is_matched || selectedIds.includes(line.id);
              return (
                <div
                  key={line.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/70 bg-bg/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    {isMatchable && canMutate ? (
                      <ErpCheckbox
                        id={`rec-line-check-${line.id}`}
                        name={`matched_line_${line.id}`}
                        checked={checked}
                        disabled={line.is_matched || submitting}
                        onChange={() => toggleLine(line.id)}
                        className="size-3.5"
                      />
                    ) : null}
                    <span className="font-mono text-[11px] text-muted">
                      {formatDateId(line.line_date)}
                    </span>
                    <span className="font-medium text-ink">{line.description}</span>
                    {line.reference_no ? (
                      <span className="font-mono text-[11px] text-muted">
                        Ref {line.reference_no}
                      </span>
                    ) : null}
                    <ErpStatusBadge
                      tone={line.direction === "CREDIT" ? "mint" : "peach"}
                      className="px-2 py-0.5 text-[10px]"
                    >
                      {formatEnumLabel(line.direction)}
                    </ErpStatusBadge>
                    {line.is_matched ? (
                      <ErpStatusBadge tone="sky" mono={false} className="px-2 py-0.5 text-[10px]">
                        Matched
                      </ErpStatusBadge>
                    ) : null}
                    {line.matched_journal_entry_id ? (
                      <Link
                        href={`/finance/journals/${line.matched_journal_entry_id}`}
                        className="font-mono text-[11px] text-accent hover:underline"
                      >
                        {line.matched_journal_number ?? line.matched_journal_entry_id.slice(0, 8)}
                      </Link>
                    ) : null}
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-ink">
                    {formatIdr(line.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {isMatchable && canMutate ? (
          <div className="space-y-3 rounded-xl border border-line bg-bg/60 p-4 text-xs">
            {hasVariance ? (
              <div className="space-y-2">
                <ErpCheckboxField
                  id={`rec-create-adj-${rec.id}`}
                  name="create_adjustment"
                  checked={createAdj}
                  disabled={submitting}
                  onChange={(e) => setCreateAdj(e.target.checked)}
                  className="size-3.5"
                  label={`Create adjustment entry for ${formatIdr(rec.difference_amount)} variance (routes to Approval Inbox)`}
                />
                {createAdj ? (
                  <ErpInput
                    id={`rec-adj-notes-${rec.id}`}
                    name="adjustment_notes"
                    noMargin
                    sizeVariant="compact"
                    aria-label="Adjustment notes"
                    value={adjNotes}
                    onChange={(e) => setAdjNotes(e.target.value)}
                    placeholder="Adjustment notes..."
                    className="bg-surface text-xs"
                  />
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="font-mono text-[11px] text-muted">
                Selected to match: {selectedIds.length} line(s)
              </span>
              <ErpButton
                size="sm"
                variant="cta"
                disabled={submitting || (hasVariance && !createAdj)}
                onClick={() =>
                  void onCompleteMatch({
                    matchedLineIds: selectedIds,
                    createAdjustmentForDiff: hasVariance && createAdj,
                    adjustmentNotes: adjNotes.trim(),
                  })
                }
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
      </div>
    </ErpFormSectionCard>
  );
}
