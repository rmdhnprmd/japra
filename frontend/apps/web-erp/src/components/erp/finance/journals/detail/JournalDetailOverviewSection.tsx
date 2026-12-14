"use client";

import type { JournalEntryDetailDto } from "@japra/api-contract";
import {
  ArrowUpRight,
  Building2,
  Calendar,
  Coins,
  FileCheck2,
  PenLine,
  RotateCcw,
  Scale,
  User,
} from "lucide-react";
import Link from "next/link";
import { resolveJournalSourceLink } from "@/components/erp/finance/journals/detail/journalDetailUtils";
import { JOURNAL_ROUTES } from "@/components/erp/finance/journals/journalUtils";
import { JOURNAL_SOURCE_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailIdentityHeader,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";

function renderJournalMedia(sourceType: string) {
  const normalized = sourceType.toUpperCase();
  const Icon =
    normalized === "REVERSAL"
      ? RotateCcw
      : normalized === "MANUAL"
        ? PenLine
        : Scale;

  return (
    <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl border border-line bg-bg/60 text-accent">
      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
    </span>
  );
}

/**
 * Unboxed Quiet Luxury overview section for a General Ledger Journal detail sheet.
 */
export function JournalDetailOverviewSection({
  entry,
}: {
  entry: JournalEntryDetailDto;
}) {
  const sourceHref = resolveJournalSourceLink(entry);
  const currencyCode = entry.currency_code ?? "IDR";
  const hasForeignRate =
    Boolean(entry.exchange_rate) && entry.exchange_rate !== 1;
  const entryTitle =
    entry.description?.trim() || `${formatEnumLabel(entry.source_type)} Entry`;

  return (
    <section
      aria-label="Journal entry overview"
      className="py-7 first:pt-0"
    >
      <ErpDetailIdentityHeader
        media={renderJournalMedia(entry.source_type)}
        name={entryTitle}
        code={entry.journal_number}
        codeLabel="journal number"
        badges={
          <ErpStatusBadge
            tone={JOURNAL_SOURCE_TONES[entry.source_type] ?? "surface"}
            mono={false}
          >
            {formatEnumLabel(entry.source_type)}
          </ErpStatusBadge>
        }
      />

      {entry.parent_entry || entry.reversal_entry ? (
        <div className="mt-5 space-y-2.5">
          {entry.parent_entry ? (
            <ErpCallout tone="warning" size="sm">
              Contra reversal for original entry{" "}
              <Link
                href={JOURNAL_ROUTES.detail(entry.parent_entry.id)}
                className="font-mono font-semibold underline underline-offset-4"
              >
                {entry.parent_entry.journal_number}
              </Link>{" "}
              ({formatDateId(entry.parent_entry.posting_date)}).
            </ErpCallout>
          ) : null}

          {entry.reversal_entry ? (
            <ErpCallout tone="neutral" size="sm">
              Reversed by contra journal{" "}
              <Link
                href={JOURNAL_ROUTES.detail(entry.reversal_entry.id)}
                className="font-mono font-semibold text-accent underline underline-offset-4"
              >
                {entry.reversal_entry.journal_number}
              </Link>{" "}
              ({formatDateId(entry.reversal_entry.posting_date)}).
            </ErpCallout>
          ) : null}
        </div>
      ) : null}

      <ErpDetailFieldGrid className="mt-7">
        <ErpDetailField
          icon={Calendar}
          label="Posting Date"
          mono
          muted={!entry.posting_date}
        >
          <div className="min-w-0">
            <span>{formatDateId(entry.posting_date)}</span>
            {entry.transaction_date ? (
              <p className="mt-0.5 font-sans text-xs font-normal text-muted">
                Recorded {formatDateId(entry.transaction_date)}
              </p>
            ) : null}
          </div>
        </ErpDetailField>

        <ErpDetailField icon={FileCheck2} label="Source Trigger">
          <div className="min-w-0">
            {sourceHref ? (
              <Link
                href={sourceHref}
                className="inline-flex items-center gap-1 text-[13.5px] font-medium text-accent transition hover:underline"
              >
                <span>{formatEnumLabel(entry.source_type)}</span>
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            ) : (
              <span>{formatEnumLabel(entry.source_type)}</span>
            )}
            {entry.source_id ? (
              <p className="mt-0.5 font-mono text-xs font-normal text-muted">
                Ref {entry.source_id.slice(0, 8)}
              </p>
            ) : null}
          </div>
        </ErpDetailField>

        <ErpDetailField
          icon={Building2}
          label="Branch"
          muted={!entry.branch_name}
        >
          {entry.branch_name ?? "Not assigned"}
        </ErpDetailField>

        <ErpDetailField icon={Coins} label="Currency & Rate" mono>
          <div className="min-w-0">
            <span>{currencyCode}</span>
            <p className="mt-0.5 font-sans text-xs font-normal text-muted">
              {hasForeignRate
                ? `Rate ${entry.exchange_rate}`
                : "Base Currency"}
            </p>
          </div>
        </ErpDetailField>

        <ErpDetailField icon={User} label="Prepared By">
          {entry.created_by_name ?? "System / GL Engine"}
        </ErpDetailField>
      </ErpDetailFieldGrid>
    </section>
  );
}
