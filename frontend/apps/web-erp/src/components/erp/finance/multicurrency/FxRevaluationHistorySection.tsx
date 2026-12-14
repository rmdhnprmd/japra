"use client";

import type { FxRevaluationRunRecord } from "@japra/api-contract";
import { Scale } from "lucide-react";
import Link from "next/link";
import {
  formatRateId,
  pluralize,
} from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface FxRevaluationHistorySectionProps {
  revaluations: FxRevaluationRunRecord[];
  canMutate: boolean;
  onOpenRevalModal: () => void;
}

/**
 * Unboxed period-end FX revaluation history section.
 */
export function FxRevaluationHistorySection({
  revaluations,
  canMutate,
  onOpenRevalModal,
}: FxRevaluationHistorySectionProps) {
  return (
    <section className="space-y-4" aria-labelledby="mc-reval-history-heading">
      <ErpSectionHeader
        id="mc-reval-history-heading"
        title="Unrealized revaluation history"
        description="Posted period-end FX revaluation runs and unrealized gain/loss adjustments."
        meta={pluralize(revaluations.length, "run")}
        actions={
          canMutate ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="xs"
              onClick={onOpenRevalModal}
            >
              <Scale className="size-3.5" aria-hidden />
              <span>Run revaluation</span>
            </ErpButton>
          ) : undefined
        }
      />

      {revaluations.length === 0 ? (
        <ErpEmptyState
          icon={Scale}
          title="No revaluation runs posted yet"
          description="Run period-end mark-to-market revaluation to post unrealized FX adjustments on open positions."
          actions={
            canMutate ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenRevalModal}
              >
                <Scale className="size-3.5" aria-hidden />
                <span>Run FX Revaluation</span>
              </ErpButton>
            ) : undefined
          }
        />
      ) : (
        <ErpTableShell
          minWidthClassName="min-w-[640px]"
          head={
            <tr>
              <th scope="col" className="py-3 pl-4 pr-3">
                As Of
              </th>
              <th scope="col" className="px-3 py-3">
                Branch
              </th>
              <th scope="col" className="px-3 py-3">
                Currency
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Closing Rate
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Unrealized FX (IDR)
              </th>
              <th scope="col" className="py-3 pl-3 pr-4 text-right">
                GL Entry
              </th>
            </tr>
          }
        >
          {revaluations.map((r) => (
            <tr key={r.id} className="transition-colors hover:bg-surface-2/40">
              <td className="py-3 pl-4 pr-3 text-muted tabular-nums">
                {formatDateId(r.as_of_date)}
              </td>
              <td className="px-3 py-3 text-ink">
                {r.branch_name ?? r.branch_id}
              </td>
              <td className="px-3 py-3 font-mono font-semibold text-ink">
                {r.currency_code}
              </td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                {formatRateId(r.closing_rate)}
              </td>
              <td
                className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                  r.unrealized_gain_loss_idr >= 0
                    ? "text-positive"
                    : "text-danger-ink"
                }`}
              >
                {formatIdr(r.unrealized_gain_loss_idr)}
              </td>
              <td className="py-3 pl-3 pr-4 text-right">
                {r.journal_entry_id ? (
                  <Link
                    href={`/finance/journals/${r.journal_entry_id}`}
                    className="font-mono text-[11px] text-accent hover:underline"
                  >
                    Journal →
                  </Link>
                ) : (
                  <span className="text-[11px] text-muted">—</span>
                )}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      )}
    </section>
  );
}
