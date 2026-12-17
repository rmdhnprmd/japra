"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { ErpCheckbox } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export function StatementLineMatchStatus({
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

interface BankReconciliationMobileLinesProps {
  lines: BankReconciliationDetailDto["lines"];
  showSelectionControls: boolean;
  selectedIds: string[];
  submitting: boolean;
  onToggleLine: (lineId: string) => void;
}

export function BankReconciliationMobileLines({
  lines,
  showSelectionControls,
  selectedIds,
  submitting,
  onToggleLine,
}: BankReconciliationMobileLinesProps) {
  return (
    <div className="space-y-2.5 sm:hidden">
      {lines.length === 0 ? (
        <p className="text-xs text-muted">
          No statement lines attached to this reconciliation.
        </p>
      ) : (
        lines.map((line) => {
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
  );
}
