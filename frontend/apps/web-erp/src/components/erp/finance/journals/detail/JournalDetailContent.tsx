"use client";

import type { JournalEntryDetailDto } from "@japra/api-contract";
import { Scale } from "lucide-react";
import Link from "next/link";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

function resolveJournalSourceLink(entry: JournalEntryDetailDto): string | null {
  if (!entry.source_id) return null;
  const src = entry.source_type.toUpperCase();
  if (src === "MANUAL" || src === "OPENING_BALANCE") return `/approvals/${entry.source_id}`;
  if (src === "REVERSAL" && entry.parent_entry) return `/finance/journals/${entry.parent_entry.id}`;
  if (src === "AP_PAYMENT" || src === "AP_BILL_VERIFY") return `/finance/ap/${entry.source_id}`;
  if (src === "BANK_RECONCILIATION") return `/finance/cash-bank/reconciliations/${entry.source_id}`;
  if (src === "SHORTAGE_CLAIM_WRITE_OFF" || src === "SHORTAGE_CLAIM_CASH") {
    return `/finance/periods/shortage-claims/${entry.source_id}`;
  }
  if (src === "SALES_INVOICE" || src === "AR_RECEIPT") return `/sales/invoices/${entry.source_id}`;
  if (src === "CREDIT_NOTE" || src === "CREDIT_NOTE_RETURN") {
    return `/sales/credit-notes/${entry.source_id}`;
  }
  if (src === "GRN") return `/purchasing/grns/${entry.source_id}`;
  return null;
}

export function buildJournalMetaItems(entry: JournalEntryDetailDto): ErpDocumentMetaItem[] {
  const sourceHref = resolveJournalSourceLink(entry);
  return [
    {
      label: "Posting Date",
      value: formatDateId(entry.posting_date),
      subvalue: entry.branch_name ?? undefined,
      mono: true,
    },
    {
      label: "Source Trigger",
      value: sourceHref ? (
        <Link href={sourceHref} className="text-accent hover:underline">
          {formatEnumLabel(entry.source_type)} →
        </Link>
      ) : (
        formatEnumLabel(entry.source_type)
      ),
      subvalue: entry.source_id ? `Ref ${entry.source_id.slice(0, 8)}` : undefined,
    },
    {
      label: "Currency & Rate",
      value: entry.currency_code ?? "IDR",
      subvalue:
        entry.exchange_rate && entry.exchange_rate !== 1
          ? `Rate ${entry.exchange_rate}`
          : "Base Currency",
      mono: true,
    },
    {
      label: "Created By",
      value: entry.created_by_name ?? "System / GL Engine",
      subvalue: entry.transaction_date ? formatDateId(entry.transaction_date) : undefined,
    },
  ];
}

export function JournalDetailLinesCard({ entry }: { entry: JournalEntryDetailDto }) {
  return (
    <ErpFormSectionCard
      icon={Scale}
      title={`Journal Lines (${entry.lines.length})`}
      description={entry.description ?? "Balanced double-entry debit and credit GL lines."}
      headerBorder={false}
    >
      <div className="mt-3 space-y-3">
        {entry.parent_entry ? (
          <ErpCallout tone="warning" size="sm">
            Contra reversal for original entry{" "}
            <Link
              href={`/finance/journals/${entry.parent_entry.id}`}
              className="font-mono font-semibold underline"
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
              href={`/finance/journals/${entry.reversal_entry.id}`}
              className="font-mono font-semibold text-accent underline"
            >
              {entry.reversal_entry.journal_number}
            </Link>{" "}
            ({formatDateId(entry.reversal_entry.posting_date)}).
          </ErpCallout>
        ) : null}

        <ErpTableShell
          head={
            <tr>
              <th className="px-4 py-2.5">Account (COA)</th>
              <th className="px-4 py-2.5">Memo</th>
              <th className="px-4 py-2.5 text-right">Debit</th>
              <th className="px-4 py-2.5 text-right">Credit</th>
            </tr>
          }
        >
          {entry.lines.map((line) => (
            <tr key={line.id} className="hover:bg-surface-2/30">
              <td className="px-4 py-3">
                <p className="font-medium text-ink">
                  <span className="font-mono text-accent">{line.coa_code}</span>{" "}
                  {line.coa_name}
                </p>
                {line.account_type ? (
                  <p className="text-[11px] text-muted">{formatEnumLabel(line.account_type)}</p>
                ) : null}
              </td>
              <td className="px-4 py-3 text-xs text-muted">{line.memo ?? "—"}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                {line.debit > 0 ? formatIdr(line.debit) : "—"}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                {line.credit > 0 ? formatIdr(line.credit) : "—"}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      </div>
    </ErpFormSectionCard>
  );
}

export function JournalDetailSidebar({ entry }: { entry: JournalEntryDetailDto }) {
  const entries: ErpDocumentAuditEntry[] = [
    {
      label: "Posted to GL",
      actor: entry.created_by_name ?? "System / GL",
      timestamp: entry.transaction_date,
    },
    ...(entry.reversal_entry
      ? [
          {
            label: "Reversed",
            actor: entry.reversal_entry.journal_number,
            timestamp: entry.reversal_entry.created_at,
          },
        ]
      : []),
  ];

  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="Double-Entry Balance"
        subtotal={entry.total_debit}
        tax={0}
        total={entry.total_debit}
        extraRows={[
          { label: "Total Debit", amount: entry.total_debit, tone: "default" },
          { label: "Total Credit", amount: entry.total_credit, tone: "success" },
        ]}
      />
      <ErpDocumentAuditCard entries={entries} timeline={entry.audit_timeline} />
    </>
  );
}
