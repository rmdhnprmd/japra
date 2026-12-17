"use client";

import type { AccountLedgerReportDto, CoaAccountDto } from "@japra/api-contract";
import { BookOpen } from "lucide-react";
import Link from "next/link";
import { FinancialReportMetadataBar } from "@/components/erp/finance/reports/FinancialReportMetadataBar";
import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface AccountLedgerReportViewProps {
  accounts: CoaAccountDto[];
  selectedCoaId: string;
  onSelectCoaId: (coaId: string) => void;
  report: AccountLedgerReportDto | null;
  periodLabel: string;
  searchQuery: string;
}

/**
 * General Ledger Detail (Account Ledger / Buku Besar) view displaying
 * Opening Balance, chronological journal postings, and Running Balance.
 */
export function AccountLedgerReportView({
  accounts,
  selectedCoaId,
  onSelectCoaId,
  report,
  periodLabel,
  searchQuery,
}: AccountLedgerReportViewProps) {
  const needle = searchQuery.trim().toLowerCase();
  const entries = report?.entries ?? [];
  const filteredEntries = needle
    ? entries.filter(
        (e) =>
          e.journal_number.toLowerCase().includes(needle) ||
          e.description.toLowerCase().includes(needle) ||
          (e.memo ?? "").toLowerCase().includes(needle) ||
          e.source_type.toLowerCase().includes(needle),
      )
    : entries;

  const accountSelector = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-line bg-surface p-3.5">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-ink">Chart of Account</p>
        <p className="text-[11px] text-muted">
          Select an account or click any account code in Trial Balance, P&amp;L, or Balance Sheet.
        </p>
      </div>
      <ErpSelect
        id="account-ledger-coa-select"
        aria-label="Select Chart of Account"
        sizeVariant="compact"
        noMargin
        value={selectedCoaId}
        onChange={(e) => onSelectCoaId(e.target.value)}
        className="w-full sm:w-80"
      >
        <option value="">Select account...</option>
        {accounts.map((acc) => (
          <option key={acc.id} value={acc.id}>
            {acc.code} · {acc.name} ({acc.account_type})
          </option>
        ))}
      </ErpSelect>
    </div>
  );

  if (!selectedCoaId || !report) {
    return (
      <div className="space-y-6">
        {accountSelector}
        <ErpEmptyState
          icon={BookOpen}
          title="Select an account to view its General Ledger"
          description="Inspect opening balance, debit/credit journal movements, and chronological running balance."
        />
      </div>
    );
  }

  const { summary, account } = report;
  const figures: ErpSummaryFigure[] = [
    { key: "opening", label: "Opening Balance", value: formatIdr(summary.opening_balance) },
    { key: "debit", label: "Period Debit", value: formatIdr(summary.period_debit) },
    { key: "credit", label: "Period Credit", value: formatIdr(summary.period_credit) },
    {
      key: "entries",
      label: "Posted Lines",
      value: summary.entry_count,
      hint: `${account.account_type} · ${account.normal_side} normal`,
    },
  ];

  return (
    <div className="space-y-6">
      {accountSelector}

      <FinancialReportMetadataBar
        branchName={report.branch_name}
        viewScope={report.view_scope}
        periodLabel={`${account.code} ${account.name} · ${periodLabel}`}
        eliminationApplied={false}
      />

      <ErpSummaryStrip
        ariaLabel="Account ledger summary"
        primary={{
          label: "Closing Balance",
          value: formatIdr(summary.closing_balance),
          hint: `Net movement ${formatIdr(summary.net_movement)}`,
        }}
        figures={figures}
      />

      <section className="space-y-3" aria-labelledby="gl-detail-heading">
        <ErpSectionHeader
          id="gl-detail-heading"
          title="Chronological Ledger Movements"
          meta={
            needle
              ? `${filteredEntries.length} of ${entries.length} lines`
              : `${entries.length} ${entries.length === 1 ? "line" : "lines"}`
          }
        />

        <ErpTableShell
          scrollable={false}
          minWidthClassName="min-w-[820px] border-collapse"
          head={
            <tr>
              <th scope="col" className="w-28 px-4 py-3">Date</th>
              <th scope="col" className="w-36 px-4 py-3">Journal</th>
              <th scope="col" className="px-4 py-3">Source &amp; Description</th>
              <th scope="col" className="w-32 px-4 py-3 text-right">Debit</th>
              <th scope="col" className="w-32 px-4 py-3 text-right">Credit</th>
              <th scope="col" className="w-36 px-4 py-3 text-right">Running Balance</th>
            </tr>
          }
          footClassName="border-t-2 border-line-strong bg-surface-2/70 font-semibold text-ink"
          foot={
            <tr>
              <td colSpan={3} className="px-4 py-3 text-xs font-semibold text-ink">
                Closing Balance
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                {formatIdr(summary.period_debit)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                {formatIdr(summary.period_credit)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-ink">
                {formatIdr(summary.closing_balance)}
              </td>
            </tr>
          }
        >
          <tr className="bg-surface-2/40 text-xs font-medium text-ink">
            <td colSpan={5} className="px-4 py-2.5">
              Opening Balance {report.filters.date_from ? `(prior to ${formatDateId(report.filters.date_from)})` : ""}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
              {formatIdr(summary.opening_balance)}
            </td>
          </tr>
          {filteredEntries.length === 0 ? (
            <ErpTableEmptyRow
              colSpan={6}
              message={needle ? "No ledger movements match the search query." : "No posted movements in this period."}
            />
          ) : (
            filteredEntries.map((row) => (
              <tr key={row.line_id} className="transition-colors hover:bg-surface-2/40">
                <td className="px-4 py-3 font-mono text-xs text-muted">{formatDateId(row.posting_date)}</td>
                <td className="px-4 py-3 font-mono text-xs font-semibold">
                  <Link href={`/finance/journals/${row.journal_entry_id}`} className="text-accent hover:underline">
                    {row.journal_number}
                  </Link>
                </td>
                <td className="px-4 py-3 text-xs text-ink">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ErpStatusBadge tone="surface" className="text-[10px]">{row.source_type}</ErpStatusBadge>
                    {report.view_scope === "CONSOLIDATED" && row.branch_code ? (
                      <ErpStatusBadge tone="sky" className="text-[10px]">{row.branch_code}</ErpStatusBadge>
                    ) : null}
                    <span className="font-medium">{row.description}</span>
                  </div>
                  {row.memo && row.memo !== row.description ? (
                    <p className="mt-0.5 text-[11px] text-muted">{row.memo}</p>
                  ) : null}
                </td>
                <td className={cn("px-4 py-3 text-right font-mono text-xs tabular-nums", row.debit > 0 ? "text-ink" : "text-muted")}>
                  {formatIdr(row.debit)}
                </td>
                <td className={cn("px-4 py-3 text-right font-mono text-xs tabular-nums", row.credit > 0 ? "text-ink" : "text-muted")}>
                  {formatIdr(row.credit)}
                </td>
                <td className={cn("px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums", row.running_balance < 0 ? "text-danger-ink" : "text-ink")}>
                  {formatIdr(row.running_balance)}
                </td>
              </tr>
            ))
          )}
        </ErpTableShell>
      </section>
    </div>
  );
}
