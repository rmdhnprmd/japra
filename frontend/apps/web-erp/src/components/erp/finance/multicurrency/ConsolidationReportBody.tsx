"use client";

import type { InterbranchConsolidationReportDto } from "@japra/api-contract";
import { AlertTriangle } from "lucide-react";
import {
  formatPresentationCurrency,
  formatRateId,
  pluralize,
} from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";

interface ConsolidationReportBodyProps {
  report: InterbranchConsolidationReportDto;
}

export function ConsolidationReportBody({
  report,
}: ConsolidationReportBodyProps) {
  const code = report.presentation_currency ?? "IDR";
  const fmt = (n: number) => formatPresentationCurrency(n, code);
  const summary = report.consolidated_summary;

  const netProfitClass =
    summary.net_profit > 0
      ? "text-positive"
      : summary.net_profit < 0
        ? "text-danger"
        : "text-ink";

  const figures: ErpSummaryFigure[] = [
    {
      key: "consolidated-revenue",
      label: "Consolidated revenue",
      value: <span className="font-mono">{fmt(summary.total_revenue)}</span>,
      hint: `Gross profit ${fmt(summary.gross_profit)}`,
    },
    {
      key: "total-assets",
      label: "Total assets (eliminated)",
      value: <span className="font-mono">{fmt(summary.total_assets)}</span>,
      hint: `Liabilities ${fmt(summary.total_liabilities)}`,
    },
    {
      key: "trial-balance",
      label: "Trial balance",
      value: summary.trial_balance_is_balanced ? "Balanced" : "Imbalance",
      tone: summary.trial_balance_is_balanced ? "positive" : "danger",
      hint: summary.trial_balance_is_balanced
        ? "Inter-branch TB verified"
        : "Review inter-branch TB",
    },
  ];

  return (
    <div className="space-y-8">
      <ErpSummaryStrip
        ariaLabel="Consolidated financial summary"
        primary={{
          label: `Consolidated net profit (${code})`,
          value: (
            <span className={`font-mono ${netProfitClass}`}>
              {fmt(summary.net_profit)}
            </span>
          ),
          hint: `${pluralize(report.branch_count, "active branch", "active branches")} · 1 ${code} = Rp ${formatRateId(report.idr_per_presentation_unit)}`,
        }}
        figures={figures}
      />

      <section className="space-y-4" aria-labelledby="mc-branch-breakdown-heading">
        <ErpSectionHeader
          id="mc-branch-breakdown-heading"
          title="Branch breakdown"
          description={`Translated to ${code} across all active operational branches.`}
          meta={pluralize(report.branch_count, "branch", "branches")}
        />

        <ErpTableShell
          isEmpty={report.branches.length === 0}
          emptyMessage="No branch financial data found."
          minWidthClassName="min-w-[680px]"
          head={
            <tr>
              <th scope="col" className="py-3 pl-4 pr-3">
                Branch
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Revenue
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                COGS
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Expenses
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Net Profit
              </th>
              <th scope="col" className="py-3 pl-3 pr-4 text-right">
                Total Assets
              </th>
            </tr>
          }
          foot={
            report.branches.length > 0 ? (
              <tr>
                <td className="py-3 pl-4 pr-3 text-ink">Consolidated total</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                  {fmt(summary.total_revenue)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                  {fmt(summary.total_cogs)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                  {fmt(summary.total_expenses)}
                </td>
                <td
                  className={`px-3 py-3 text-right font-mono tabular-nums ${
                    summary.net_profit >= 0 ? "text-positive" : "text-danger-ink"
                  }`}
                >
                  {fmt(summary.net_profit)}
                </td>
                <td className="py-3 pl-3 pr-4 text-right font-mono tabular-nums text-ink">
                  {fmt(summary.total_assets)}
                </td>
              </tr>
            ) : undefined
          }
        >
          {report.branches.map((b) => (
            <tr
              key={b.branch_id}
              className="transition-colors hover:bg-surface-2/40"
            >
              <td className="py-3 pl-4 pr-3 font-medium text-ink">
                {b.branch_name}
              </td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                {fmt(b.revenue)}
              </td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                {fmt(b.cogs)}
              </td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                {fmt(b.expenses)}
              </td>
              <td
                className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                  b.net_profit >= 0 ? "text-positive" : "text-danger-ink"
                }`}
              >
                {fmt(b.net_profit)}
              </td>
              <td className="py-3 pl-3 pr-4 text-right font-mono tabular-nums text-ink">
                {fmt(b.total_assets)}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      </section>

      {report.eliminated_interbranch_accounts.length > 0 ? (
        <ErpCallout
          tone="warning"
          size="md"
          icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
        >
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider">
            Eliminated Inter-branch Clearing Accounts (1190 / 2190)
          </p>
          <div className="mt-2 space-y-1">
            {report.eliminated_interbranch_accounts.map((acc) => (
              <div
                key={acc.coa_code}
                className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums"
              >
                <span>
                  {acc.coa_code} — {acc.coa_name}
                </span>
                <span>
                  Dr {fmt(acc.debit)} / Cr {fmt(acc.credit)}
                </span>
              </div>
            ))}
          </div>
        </ErpCallout>
      ) : null}
    </div>
  );
}
