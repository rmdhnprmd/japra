"use client";

import type { AgingCounterpartyRowDto, AgingReportDto } from "@japra/api-contract";
import { ChevronDown, ChevronRight, Clock } from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";
import { FinancialReportMetadataBar } from "@/components/erp/finance/reports/FinancialReportMetadataBar";
import { formatSharePercent } from "@/components/erp/finance/reports/reportUtils";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface AgingReportViewProps {
  report: AgingReportDto;
  searchQuery: string;
}

function matchesSearch(row: AgingCounterpartyRowDto, needle: string): boolean {
  if (!needle) return true;
  if (row.counterparty_name.toLowerCase().includes(needle)) return true;
  return row.documents.some((d) => d.document_number.toLowerCase().includes(needle));
}

/**
 * Shared AR Aging (Customer Receivables) and AP Aging (Supplier Payables)
 * schedule with 5 aging buckets and inline document drill-down.
 */
export function AgingReportView({ report, searchQuery }: AgingReportViewProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const isAr = report.report_type === "AR_AGING";
  const needle = searchQuery.trim().toLowerCase();
  const filteredRows = report.rows.filter((r) => matchesSearch(r, needle));
  const { summary } = report;

  function toggleRow(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const figures: ErpSummaryFigure[] = [
    { key: "current", label: "Current", value: formatIdr(summary.current) },
    { key: "b130", label: "1–30 Days", value: formatIdr(summary.days_1_30) },
    {
      key: "b3160",
      label: "31–60 Days",
      value: formatIdr(summary.days_31_60),
      tone: summary.days_31_60 > 0 ? "warning" : "default",
    },
    {
      key: "over60",
      label: "61+ Days",
      value: formatIdr(summary.days_61_90 + summary.days_over_90),
      tone: summary.days_61_90 + summary.days_over_90 > 0 ? "danger" : "default",
      hint: `${summary.counterparty_count} ${isAr ? "customers" : "suppliers"} · ${summary.document_count} docs`,
    },
  ];

  return (
    <div className="space-y-8">
      <FinancialReportMetadataBar
        branchName={report.branch_name}
        viewScope={report.view_scope}
        periodLabel={`As of ${formatDateId(report.as_of_date)}`}
        eliminationApplied={false}
      />

      <ErpSummaryStrip
        ariaLabel={isAr ? "AR aging summary" : "AP aging summary"}
        primary={{
          label: isAr ? "Total Open Receivables (AR)" : "Total Open Payables (AP)",
          value: formatIdr(summary.total_outstanding),
          hint:
            summary.total_outstanding > 0
              ? `${formatSharePercent(summary.total_overdue, summary.total_outstanding)} overdue (${formatIdr(summary.total_overdue)})`
              : "No open outstanding balances",
          children:
            summary.total_outstanding > 0 ? (
              <div className="max-w-md pt-1">
                <ErpProgressBar
                  height="xs"
                  trackTone="line"
                  max={summary.total_outstanding}
                  segments={[
                    { value: summary.current, color: "var(--positive)" },
                    { value: summary.days_1_30 + summary.days_31_60, color: "var(--warning)" },
                    { value: summary.days_61_90 + summary.days_over_90, color: "var(--danger)" },
                  ]}
                />
              </div>
            ) : null,
        }}
        figures={figures}
      />

      <section className="space-y-3" aria-labelledby="aging-table-heading">
        <ErpSectionHeader
          id="aging-table-heading"
          title={isAr ? "Customer Receivables Aging" : "Supplier Payables Aging"}
          meta={
            needle
              ? `${filteredRows.length} of ${report.rows.length} ${isAr ? "customers" : "suppliers"}`
              : `${report.rows.length} ${isAr ? "customers" : "suppliers"}`
          }
        />

        {filteredRows.length === 0 ? (
          <ErpEmptyState
            icon={Clock}
            title={needle ? "No matching aging records" : `No open ${isAr ? "receivables" : "payables"} as of ${formatDateId(report.as_of_date)}`}
            description={needle ? "Try another customer, supplier, or document number." : "All issued invoices/bills up to this cutoff date are settled."}
          />
        ) : (
          <ErpTableShell
            scrollable={false}
            minWidthClassName="min-w-[880px] border-collapse"
            head={
              <tr>
                <th scope="col" className="px-4 py-3">{isAr ? "Customer" : "Supplier"}</th>
                <th scope="col" className="px-3 py-3 text-right">Current</th>
                <th scope="col" className="px-3 py-3 text-right">1–30d</th>
                <th scope="col" className="px-3 py-3 text-right">31–60d</th>
                <th scope="col" className="px-3 py-3 text-right">61–90d</th>
                <th scope="col" className="px-3 py-3 text-right">&gt;90d</th>
                <th scope="col" className="px-4 py-3 text-right">Total</th>
              </tr>
            }
            footClassName="border-t-2 border-line-strong bg-surface-2/70 font-semibold text-ink"
            foot={
              <tr>
                <td className="px-4 py-3 text-xs font-semibold">Total ({summary.document_count} docs)</td>
                <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">{formatIdr(summary.current)}</td>
                <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">{formatIdr(summary.days_1_30)}</td>
                <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">{formatIdr(summary.days_31_60)}</td>
                <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">{formatIdr(summary.days_61_90)}</td>
                <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-danger-ink">{formatIdr(summary.days_over_90)}</td>
                <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums">{formatIdr(summary.total_outstanding)}</td>
              </tr>
            }
          >
            {filteredRows.map((row) => {
              const isOpen = Boolean(expandedIds[row.counterparty_id]);
              return (
                <Fragment key={row.counterparty_id}>
                  <tr
                    className="cursor-pointer transition-colors hover:bg-surface-2/40"
                    onClick={() => toggleRow(row.counterparty_id)}
                  >
                    <td className="px-4 py-3 text-xs font-medium text-ink">
                      <span className="inline-flex items-center gap-2">
                        {isOpen ? <ChevronDown className="size-3.5 text-muted" /> : <ChevronRight className="size-3.5 text-muted" />}
                        <span>{row.counterparty_name}</span>
                        <ErpStatusBadge tone="surface" className="text-[10px]">
                          {row.document_count}
                        </ErpStatusBadge>
                      </span>
                    </td>
                    <td className={cn("px-3 py-3 text-right font-mono text-xs tabular-nums", row.current > 0 ? "text-ink" : "text-muted")}>{formatIdr(row.current)}</td>
                    <td className={cn("px-3 py-3 text-right font-mono text-xs tabular-nums", row.days_1_30 > 0 ? "text-ink" : "text-muted")}>{formatIdr(row.days_1_30)}</td>
                    <td className={cn("px-3 py-3 text-right font-mono text-xs tabular-nums", row.days_31_60 > 0 ? "text-warning-ink" : "text-muted")}>{formatIdr(row.days_31_60)}</td>
                    <td className={cn("px-3 py-3 text-right font-mono text-xs tabular-nums", row.days_61_90 > 0 ? "text-danger-ink" : "text-muted")}>{formatIdr(row.days_61_90)}</td>
                    <td className={cn("px-3 py-3 text-right font-mono text-xs tabular-nums", row.days_over_90 > 0 ? "text-danger-ink font-semibold" : "text-muted")}>{formatIdr(row.days_over_90)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-ink">{formatIdr(row.total_outstanding)}</td>
                  </tr>
                  {isOpen
                    ? row.documents.map((doc) => (
                        <tr key={doc.id} className="bg-surface-2/30 text-[11.5px]">
                          <td colSpan={4} className="py-2 pl-10 pr-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={isAr ? `/sales/invoices/${doc.id}` : `/finance/ap/${doc.id}`}
                                className="font-mono font-semibold text-accent hover:underline"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {doc.document_number}
                              </Link>
                              <ErpStatusBadge tone={doc.days_overdue > 60 ? "danger" : doc.days_overdue > 0 ? "warning" : "mint"} className="text-[10px]">
                                {doc.days_overdue > 0 ? `${doc.days_overdue}d overdue` : "Current"}
                              </ErpStatusBadge>
                              <span className="text-muted">Due {formatDateId(doc.due_date)}</span>
                            </div>
                          </td>
                          <td colSpan={2} className="px-3 py-2 text-right font-mono text-muted tabular-nums">
                            Total {formatIdr(doc.total_amount)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono font-semibold text-ink tabular-nums">
                            {formatIdr(doc.open_balance)}
                          </td>
                        </tr>
                      ))
                    : null}
                </Fragment>
              );
            })}
          </ErpTableShell>
        )}
      </section>
    </div>
  );
}
