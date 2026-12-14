"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import {
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  FileCheck2,
  Landmark,
  Scale,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailIdentityHeader,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCopyableText } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatDateId,
  formatDateTimeId,
  formatEnumLabel,
} from "@/lib/workspace/formatters";

function renderAccountMedia(accountType?: BankReconciliationDetailDto["account_type"]) {
  const Icon =
    accountType === "CASH"
      ? Wallet
      : accountType === "BANK"
        ? Landmark
        : Scale;

  return (
    <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl border border-line bg-bg/60 text-accent">
      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
    </span>
  );
}

/**
 * Unboxed Quiet Luxury overview section for a Bank Reconciliation detail sheet.
 */
export function BankReconciliationDetailOverviewSection({
  rec,
}: {
  rec: BankReconciliationDetailDto;
}) {
  const bankName = rec.bank_name?.trim() || null;
  const accountNumber = rec.account_number?.trim() || null;
  const coaParts = [
    rec.coa_code ? `COA ${rec.coa_code}` : null,
    rec.coa_name?.trim() || null,
  ].filter(Boolean);
  const coaLabel = coaParts.length > 0 ? coaParts.join(" · ") : null;

  return (
    <section aria-label="Account and reconciliation overview" className="py-7 first:pt-0">
      <ErpDetailIdentityHeader
        media={renderAccountMedia(rec.account_type)}
        name={rec.account_name ?? "Bank Account"}
        code={rec.reconciliation_number}
        codeLabel="reconciliation number"
        badges={
          rec.account_type ? (
            <ErpStatusBadge tone="surface" mono={false}>
              {formatEnumLabel(rec.account_type)}
            </ErpStatusBadge>
          ) : null
        }
      />

      <ErpDetailFieldGrid className="mt-7">
        <ErpDetailField
          icon={Landmark}
          label="Bank & Account"
          muted={!bankName && !accountNumber && !coaLabel}
        >
          {bankName || accountNumber || coaLabel ? (
            <div className="min-w-0">
              {bankName || accountNumber ? (
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[13px] font-medium tabular-nums text-ink">
                  {bankName ? <span>{bankName}</span> : null}
                  {bankName && accountNumber ? <span className="text-muted">·</span> : null}
                  {accountNumber ? (
                    <ErpCopyableText
                      value={accountNumber}
                      ariaLabel="Copy bank account number"
                    />
                  ) : null}
                </div>
              ) : null}
              {coaLabel ? (
                <p className="mt-0.5 truncate text-xs font-normal text-muted" title={coaLabel}>
                  {coaLabel}
                </p>
              ) : null}
            </div>
          ) : (
            "Not recorded"
          )}
        </ErpDetailField>

        <ErpDetailField
          icon={Calendar}
          label="Statement Date"
          mono
          muted={!rec.statement_date}
        >
          <div className="min-w-0">
            <span>{formatDateId(rec.statement_date)}</span>
            {rec.reconciled_by_name ? (
              <p className="mt-0.5 font-sans text-xs font-normal text-muted">
                Prepared by {rec.reconciled_by_name}
              </p>
            ) : null}
          </div>
        </ErpDetailField>

        <ErpDetailField
          icon={Building2}
          label="Branch"
          muted={!rec.branch_name}
        >
          {rec.branch_name ?? "Not assigned"}
        </ErpDetailField>

        <ErpDetailField
          icon={FileCheck2}
          label="Governance & GL"
          muted={!rec.adjustment_journal && !rec.approval_item_id}
        >
          {rec.adjustment_journal ? (
            <Link
              href={`/finance/journals/${rec.adjustment_journal.id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>{rec.adjustment_journal.journal_number}</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : rec.approval_item_id ? (
            <Link
              href={`/approvals/${rec.approval_item_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>Approval Inbox</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            "No variance adjustment"
          )}
        </ErpDetailField>

        {rec.reconciled_at ? (
          <ErpDetailField
            icon={CheckCircle2}
            label="Reconciled On"
            mono
            fullWidth
          >
            <div className="min-w-0">
              <span>{formatDateTimeId(rec.reconciled_at)}</span>
              {rec.approved_by_name ? (
                <p className="mt-0.5 font-sans text-xs font-normal text-muted">
                  Approved by {rec.approved_by_name}
                </p>
              ) : null}
            </div>
          </ErpDetailField>
        ) : null}
      </ErpDetailFieldGrid>
    </section>
  );
}
