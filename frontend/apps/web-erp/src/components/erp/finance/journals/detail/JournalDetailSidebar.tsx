"use client";

import type { JournalEntryDetailDto } from "@japra/api-contract";
import Link from "next/link";
import {
  buildJournalAuditEntries,
  type JournalDetailLineSummary,
  resolveJournalSourceLink,
} from "@/components/erp/finance/journals/detail/journalDetailUtils";
import { JOURNAL_ROUTES, pluralize } from "@/components/erp/finance/journals/journalUtils";
import {
  getJournalStatusMeta,
  JOURNAL_SOURCE_TONES,
} from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface JournalDetailSidebarProps {
  entry: JournalEntryDetailDto;
  lineSummary: JournalDetailLineSummary;
}

/**
 * Sticky right-hand dossier rail for Journal Entry detail sheets,
 * presenting double-entry balance totals, specs, lineage links, and audit timeline.
 */
export function JournalDetailSidebar({
  entry,
  lineSummary,
}: JournalDetailSidebarProps) {
  const statusMeta = getJournalStatusMeta(entry);
  const sourceHref = resolveJournalSourceLink(entry);
  const currencyCode = entry.currency_code ?? "IDR";
  const hasForeignRate =
    Boolean(entry.exchange_rate) && entry.exchange_rate !== 1;

  const totalLabel = entry.is_reversed
    ? "Reversed Entry Total"
    : entry.source_type === "REVERSAL"
      ? "Contra Reversal Total"
      : "Journal Total";

  const breakdownRows: ErpDetailSpecRow[] = [
    {
      label: "Total Debit",
      value: formatIdr(entry.total_debit),
      mono: true,
    },
    {
      label: "Total Credit",
      value: formatIdr(entry.total_credit),
      mono: true,
      tone: lineSummary.isBalanced ? "positive" : "danger",
    },
    {
      label: "Variance",
      value: formatIdr(lineSummary.variance),
      mono: true,
      tone: lineSummary.isBalanced ? "positive" : "danger",
    },
  ];

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Journal No.",
      value: entry.journal_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={statusMeta.tone} mono={false}>
          {statusMeta.label}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Source",
      value: (
        <ErpStatusBadge
          tone={JOURNAL_SOURCE_TONES[entry.source_type] ?? "surface"}
          mono={false}
        >
          {formatEnumLabel(entry.source_type)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Posting Date",
      value: formatDateId(entry.posting_date),
      mono: true,
      tone: entry.posting_date ? "default" : "muted",
    },
    {
      label: "Currency",
      value: hasForeignRate
        ? `${currencyCode} · ${entry.exchange_rate}`
        : currencyCode,
      mono: true,
    },
    ...(entry.created_by_name
      ? [
          {
            label: "Created By",
            value: entry.created_by_name,
            avatar: { name: entry.created_by_name },
          },
        ]
      : [
          {
            label: "Created By",
            value: "System / GL Engine",
            tone: "muted" as const,
          },
        ]),
    ...(sourceHref
      ? [
          {
            label: "Source Document",
            value: (
              <Link href={sourceHref} className="text-accent hover:underline">
                Open Record →
              </Link>
            ),
          },
        ]
      : []),
    ...(entry.parent_entry
      ? [
          {
            label: "Reversal Of",
            value: (
              <Link
                href={JOURNAL_ROUTES.detail(entry.parent_entry.id)}
                className="text-accent hover:underline"
              >
                {entry.parent_entry.journal_number}
              </Link>
            ),
            mono: true,
          },
        ]
      : []),
    ...(entry.reversal_entry
      ? [
          {
            label: "Reversed By",
            value: (
              <Link
                href={JOURNAL_ROUTES.detail(entry.reversal_entry.id)}
                className="text-accent hover:underline"
              >
                {entry.reversal_entry.journal_number}
              </Link>
            ),
            mono: true,
          },
        ]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel={totalLabel}
          total={entry.total_debit}
          totalTone={entry.is_reversed ? "muted" : "default"}
          summaryText={`${pluralize(entry.lines.length, "line")} · ${
            lineSummary.isBalanced ? "Balanced (Dr = Cr)" : "Out of balance"
          }`}
          breakdownRows={breakdownRows}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Journal Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildJournalAuditEntries(entry)}
          timeline={entry.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
