"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import Link from "next/link";
import {
  BankStatementLinesPanel,
  type BankReconciliationMatchOptions,
} from "@/components/erp/finance/cash-bank/BankStatementLinesPanel";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export function buildBankReconciliationMetaItems(
  rec: BankReconciliationDetailDto,
): ErpDocumentMetaItem[] {
  return [
    {
      label: "Cash / Bank Account",
      value: rec.account_name ?? "—",
      subvalue: [
        rec.account_type ? formatEnumLabel(rec.account_type) : null,
        rec.coa_code ? `COA ${rec.coa_code}` : null,
        rec.bank_name,
        rec.account_number,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      label: "Statement Date",
      value: formatDateId(rec.statement_date),
      subvalue: rec.branch_name ?? undefined,
      mono: true,
    },
    {
      label: "Matching Progress",
      value: `${rec.matched_count} matched / ${rec.lines.length} total`,
      subvalue: rec.unmatched_count > 0 ? `${rec.unmatched_count} unmatched` : "All lines matched",
    },
    {
      label: "Governance / GL",
      value: rec.adjustment_journal ? (
        <Link
          href={`/finance/journals/${rec.adjustment_journal.id}`}
          className="text-accent hover:underline"
        >
          {rec.adjustment_journal.journal_number} →
        </Link>
      ) : rec.approval_item_id ? (
        <Link href={`/approvals/${rec.approval_item_id}`} className="text-accent hover:underline">
          View Approval →
        </Link>
      ) : (
        "No variance adjustment"
      ),
      subvalue: rec.reconciled_by_name ? `Prepared by ${rec.reconciled_by_name}` : undefined,
      mono: Boolean(rec.adjustment_journal || rec.approval_item_id),
    },
  ];
}

export function BankReconciliationDetailSidebar({
  rec,
}: {
  rec: BankReconciliationDetailDto;
}) {
  const hasVariance = Math.abs(rec.difference_amount) >= 0.01;
  const entries: ErpDocumentAuditEntry[] = [
    ...(rec.reconciled_by_name
      ? [{ label: "Prepared", actor: rec.reconciled_by_name, timestamp: rec.statement_date }]
      : []),
    ...(rec.reconciled_at
      ? [
          {
            label: "Reconciled",
            actor: rec.approved_by_name ?? rec.reconciled_by_name ?? "Completed",
            timestamp: rec.reconciled_at,
          },
        ]
      : []),
  ];

  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="Balance Comparison"
        subtotal={rec.book_balance_snapshot}
        tax={0}
        total={rec.statement_ending_balance}
        extraRows={[
          { label: "Book Snapshot", amount: rec.book_balance_snapshot, tone: "default" },
          {
            label: "Statement Difference",
            amount: rec.difference_amount,
            tone: hasVariance ? "emphasis" : "success",
          },
        ]}
      />
      <ErpDocumentAuditCard entries={entries} timeline={rec.audit_timeline} />
    </>
  );
}

export function BankReconciliationDetailContent({
  rec,
  canMutate,
  submitting,
  onCompleteMatch,
}: {
  rec: BankReconciliationDetailDto;
  canMutate: boolean;
  submitting: boolean;
  onCompleteMatch: (options: BankReconciliationMatchOptions) => Promise<void>;
}) {
  return (
    <div className="space-y-4">
      <BankStatementLinesPanel
        reconciliation={rec}
        canMutate={canMutate}
        submitting={submitting}
        onCompleteMatch={onCompleteMatch}
      />
      {rec.notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Reconciliation Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">
              {rec.notes} · Ending Balance {formatIdr(rec.statement_ending_balance)}
            </p>
          </div>
        </ErpCallout>
      ) : null}
    </div>
  );
}
