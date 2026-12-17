"use client";

import type { FiscalYearClosingPreviewDto } from "@japra/api-contract";
import { CheckCircle2, Lock, XCircle } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface YearEndClosingPreviewCardProps {
  preview: FiscalYearClosingPreviewDto;
  canCloseAction: boolean;
  submitting: boolean;
  notes: string;
  onNotesChange: (value: string) => void;
  onOpenConfirm: () => void;
}

/**
 * Displays fiscal year-end closing readiness checks, net income summary,
 * and proposed closing journal lines transferring P&L into Retained Earnings (3201).
 */
export function YearEndClosingPreviewCard({
  preview,
  canCloseAction,
  submitting,
  notes,
  onNotesChange,
  onOpenConfirm,
}: YearEndClosingPreviewCardProps) {
  const { summary, retained_earnings_account: target } = preview;

  return (
    <ErpFormSectionCard
      icon={Lock}
      title={`FY ${preview.fiscal_year} Closing Preview · ${preview.branch_name}`}
      description={`Closes Revenue, COGS & Expense accounts as of ${formatDateId(preview.closing_date)} into ${target.code} (${target.name}).`}
      actions={
        canCloseAction ? (
          <ErpButton
            type="button"
            variant="cta"
            size="sm"
            disabled={!preview.can_close || submitting}
            onClick={onOpenConfirm}
          >
            <Lock className="size-3.5" aria-hidden />
            <span>Execute Year-End Closing</span>
          </ErpButton>
        ) : null
      }
    >
      <div className="mt-4 space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-line bg-bg/60 p-3">
            <p className="text-[11px] font-medium text-muted">Total Revenue</p>
            <p className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
              {formatIdr(summary.total_revenue)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-bg/60 p-3">
            <p className="text-[11px] font-medium text-muted">Total COGS</p>
            <p className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
              {formatIdr(summary.total_cogs)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-bg/60 p-3">
            <p className="text-[11px] font-medium text-muted">Operating Expenses</p>
            <p className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
              {formatIdr(summary.total_expenses)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-bg/60 p-3">
            <p className="text-[11px] font-medium text-muted">
              Net Income → {target.code}
            </p>
            <p
              className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                summary.net_income < 0
                  ? "text-danger-ink"
                  : summary.net_income > 0
                    ? "text-positive"
                    : "text-ink"
              }`}
            >
              {formatIdr(summary.net_income)}
            </p>
          </div>
        </div>

        <div className="grid gap-2.5 md:grid-cols-3">
          {preview.checklist.map((item) => (
            <div
              key={item.key}
              className="flex items-start justify-between gap-2 rounded-xl border border-line/80 bg-bg/50 px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-start gap-2">
                {item.passed ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" aria-hidden />
                ) : (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-danger-ink" aria-hidden />
                )}
                <div>
                  <p className="font-semibold text-ink">{item.label}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{item.detail}</p>
                </div>
              </div>
              <ErpStatusBadge tone={item.passed ? "mint" : "danger"} mono={false}>
                {item.passed ? "Ready" : "Blocked"}
              </ErpStatusBadge>
            </div>
          ))}
        </div>

        <ErpTableShell
          scrollable={false}
          minWidthClassName="min-w-[680px] border-collapse"
          head={
            <tr>
              <th scope="col" className="w-24 px-4 py-2.5">Code</th>
              <th scope="col" className="px-4 py-2.5">Account &amp; Closing Memo</th>
              <th scope="col" className="w-36 px-4 py-2.5 text-right">Debit</th>
              <th scope="col" className="w-36 px-4 py-2.5 text-right">Credit</th>
            </tr>
          }
          footClassName="border-t border-line bg-surface-2/60 font-semibold text-ink"
          foot={
            <tr>
              <td colSpan={2} className="px-4 py-2.5 text-xs">
                Total Closing Journal ({summary.line_count} lines)
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                {formatIdr(summary.total_debit)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                {formatIdr(summary.total_credit)}
              </td>
            </tr>
          }
        >
          {preview.lines.length === 0 ? (
            <ErpTableEmptyRow
              colSpan={4}
              message={`No open P&L balances found for FY ${preview.fiscal_year}.`}
            />
          ) : (
            preview.lines.map((line, idx) => (
              <tr key={`${line.coa_code}-${idx}`} className="hover:bg-surface-2/40">
                <td className="px-4 py-2.5 font-mono text-xs font-semibold text-accent">
                  {line.coa_code}
                </td>
                <td className="px-4 py-2.5 text-xs text-ink">
                  <p className="font-medium">{line.coa_name}</p>
                  <p className="text-[11px] text-muted">{line.memo}</p>
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-ink">
                  {formatIdr(line.debit)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-ink">
                  {formatIdr(line.credit)}
                </td>
              </tr>
            ))
          )}
        </ErpTableShell>

        {canCloseAction && preview.can_close ? (
          <ErpFormField htmlFor="year-end-notes" label="Closing Notes (Optional)">
            <ErpTextarea
              id="year-end-notes"
              rows={2}
              placeholder={`Fiscal Year ${preview.fiscal_year} annual closing to Retained Earnings`}
              value={notes}
              disabled={submitting}
              onChange={(e) => onNotesChange(e.target.value)}
            />
          </ErpFormField>
        ) : null}
      </div>
    </ErpFormSectionCard>
  );
}
