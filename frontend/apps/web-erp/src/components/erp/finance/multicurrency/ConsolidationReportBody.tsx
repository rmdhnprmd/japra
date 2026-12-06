"use client";

import type { InterbranchConsolidationReportDto } from "@japra/api-contract";
import { AlertTriangle, Building2 } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";

function formatPresentationCurrency(
  value: number,
  currencyCode: string,
): string {
  const normalized = currencyCode.toUpperCase();
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (normalized === "IDR") {
    const formatted = new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(abs);
    return `${sign}Rp ${formatted}`;
  }
  const formatted = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${sign}${normalized} ${formatted}`;
}

interface ConsolidationReportBodyProps {
  report: InterbranchConsolidationReportDto;
}

export function ConsolidationReportBody({
  report,
}: ConsolidationReportBodyProps) {
  const code = report.presentation_currency ?? "IDR";
  const fmt = (n: number) => formatPresentationCurrency(n, code);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ErpStatCard
          label="Consolidated Revenue"
          value={
            <p className="font-mono text-lg font-semibold text-ink">
              {fmt(report.consolidated_summary.total_revenue)}
            </p>
          }
        />
        <ErpStatCard
          label="Consolidated Net Profit"
          value={
            <p
              className={`font-mono text-lg font-semibold ${
                report.consolidated_summary.net_profit >= 0
                  ? "text-positive"
                  : "text-danger-ink"
              }`}
            >
              {fmt(report.consolidated_summary.net_profit)}
            </p>
          }
        />
        <ErpStatCard
          label="Total Assets (Eliminated)"
          value={
            <p className="font-mono text-lg font-semibold text-ink">
              {fmt(report.consolidated_summary.total_assets)}
            </p>
          }
        />
        <ErpStatCard
          label="Translation Rate / TB"
          badge={
            <ErpStatusBadge
              tone={
                report.consolidated_summary.trial_balance_is_balanced
                  ? "mint"
                  : "danger"
              }
            >
              {report.consolidated_summary.trial_balance_is_balanced
                ? "Balanced"
                : "Imbalance"}
            </ErpStatusBadge>
          }
          value={
            <p className="font-mono text-sm font-semibold text-ink">
              1 {code} = Rp{" "}
              {report.idr_per_presentation_unit.toLocaleString("id-ID")}
            </p>
          }
          footer={
            report.consolidated_summary.trial_balance_is_balanced
              ? "Consolidated trial balance verified"
              : "Review inter-branch trial balance"
          }
        />
      </div>

      <ErpFormSectionCard
        icon={Building2}
        title={`Branch Breakdown (${report.branch_count} Branches)`}
        description={`Translated to ${code} across all active operational branches.`}
        className="space-y-4"
      >
        <ErpTableShell
          isEmpty={report.branches.length === 0}
          emptyMessage="No branch financial data found."
          minWidthClassName="min-w-[680px]"
          head={
            <tr>
              <th className="px-4 py-2.5">Branch</th>
              <th className="px-4 py-2.5 text-right">Revenue</th>
              <th className="px-4 py-2.5 text-right">COGS</th>
              <th className="px-4 py-2.5 text-right">Expenses</th>
              <th className="px-4 py-2.5 text-right">Net Profit</th>
              <th className="px-4 py-2.5 text-right">Total Assets</th>
            </tr>
          }
        >
          {report.branches.map((b) => (
            <tr key={b.branch_id} className="hover:bg-surface-2/60">
              <td className="px-4 py-2.5 font-medium text-ink">
                {b.branch_name}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-ink">
                {fmt(b.revenue)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-muted">
                {fmt(b.cogs)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-muted">
                {fmt(b.expenses)}
              </td>
              <td
                className={`px-4 py-2.5 text-right font-mono font-semibold ${
                  b.net_profit >= 0 ? "text-positive" : "text-danger-ink"
                }`}
              >
                {fmt(b.net_profit)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-ink">
                {fmt(b.total_assets)}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      </ErpFormSectionCard>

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
                className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs"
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
    </>
  );
}
