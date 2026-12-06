"use client";

import type { FxRevaluationRunRecord } from "@japra/api-contract";
import { History } from "lucide-react";
import Link from "next/link";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface FxRevaluationHistoryCardProps {
  revaluations: FxRevaluationRunRecord[];
}

export function FxRevaluationHistoryCard({
  revaluations,
}: FxRevaluationHistoryCardProps) {
  if (revaluations.length === 0) return null;

  return (
    <ErpFormSectionCard
      icon={History}
      title="Unrealized Revaluation History"
      description="Posted period-end FX revaluation runs and unrealized gain/loss adjustments."
      className="space-y-4"
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">As Of</th>
            <th className="px-4 py-2.5">Branch</th>
            <th className="px-4 py-2.5">Currency</th>
            <th className="px-4 py-2.5 text-right">Closing Rate</th>
            <th className="px-4 py-2.5 text-right">Unrealized FX (IDR)</th>
            <th className="px-4 py-2.5 text-right">GL Entry</th>
          </tr>
        }
      >
        {revaluations.map((r) => (
          <tr key={r.id} className="hover:bg-surface-2/60">
            <td className="px-4 py-2.5 text-muted">
              {formatDateId(r.as_of_date)}
            </td>
            <td className="px-4 py-2.5 text-ink">
              {r.branch_name ?? r.branch_id}
            </td>
            <td className="px-4 py-2.5 font-mono font-semibold text-ink">
              {r.currency_code}
            </td>
            <td className="px-4 py-2.5 text-right font-mono text-ink">
              {r.closing_rate.toLocaleString("id-ID")}
            </td>
            <td
              className={`px-4 py-2.5 text-right font-mono font-semibold ${
                r.unrealized_gain_loss_idr >= 0
                  ? "text-positive"
                  : "text-danger-ink"
              }`}
            >
              {formatIdr(r.unrealized_gain_loss_idr)}
            </td>
            <td className="px-4 py-2.5 text-right">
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
    </ErpFormSectionCard>
  );
}
