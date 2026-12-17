"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import { useEffect, useRef } from "react";
import { formatSignedIdr } from "@/components/erp/finance/cash-bank/bankReconciliationFormUtils";
import { pluralize } from "@/components/erp/finance/cash-bank/cashBankUtils";
import type { BankReconciliationLineStats } from "@/components/erp/finance/cash-bank/detail/useBankReconciliationDetail";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailNotesBlock } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCheckbox } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { BankReconciliationMatchFooter } from "./BankReconciliationMatchFooter";
import {
  BankReconciliationMobileLines,
  StatementLineMatchStatus,
} from "./BankReconciliationMobileLines";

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
      <BankReconciliationMobileLines
        lines={rec.lines}
        showSelectionControls={showSelectionControls}
        selectedIds={selectedIds}
        submitting={submitting}
        onToggleLine={onToggleLine}
      />

      <ErpTableShell
        className="hidden sm:block"
        isEmpty={rec.lines.length === 0}
        emptyMessage="No statement lines attached to this reconciliation."
        head={
          <tr>
            {showSelectionControls ? (
              <th className="w-10 px-4 py-2.5">
                <ErpCheckbox
                  ref={selectAllRef}
                  checked={allUnmatchedSelected}
                  disabled={lineStats.unmatchedCount === 0 || submitting}
                  onChange={onToggleAllUnmatched}
                  aria-label="Select all unmatched statement lines"
                  className="size-3.5"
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

      {showSelectionControls ? (
        <BankReconciliationMatchFooter
          recId={rec.id}
          differenceAmount={rec.difference_amount}
          hasVariance={hasVariance}
          submitting={submitting}
          createAdj={createAdj}
          adjNotes={adjNotes}
          selectedCount={selectedIds.length}
          unmatchedCount={lineStats.unmatchedCount}
          canSubmitMatch={canSubmitMatch}
          onCreateAdjChange={onCreateAdjChange}
          onAdjNotesChange={onAdjNotesChange}
          onSubmitMatch={onSubmitMatch}
        />
      ) : null}

      <ErpDetailNotesBlock title="Reconciliation Notes" notes={rec.notes} />
    </ErpSplitFormSection>
  );
}
