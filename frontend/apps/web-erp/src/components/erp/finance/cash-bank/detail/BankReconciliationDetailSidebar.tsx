"use client";

import type { BankReconciliationDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { formatSignedIdr } from "@/components/erp/finance/cash-bank/bankReconciliationFormUtils";
import type { BankReconciliationLineStats } from "@/components/erp/finance/cash-bank/detail/useBankReconciliationDetail";
import { RECONCILIATION_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSettlementBar,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface BankReconciliationDetailSidebarProps {
  rec: BankReconciliationDetailDto;
  lineStats: BankReconciliationLineStats;
  hasVariance: boolean;
}

/**
 * Sticky right-hand dossier rail for Bank Reconciliation detail sheets,
 * presenting balance comparison, matching progress, specs, and audit timeline.
 */
export function BankReconciliationDetailSidebar({
  rec,
  lineStats,
  hasVariance,
}: BankReconciliationDetailSidebarProps) {
  const isCancelled = rec.status === "CANCELLED";

  const breakdownRows: ErpDetailSpecRow[] = [
    {
      label: "Book Balance Snapshot",
      value: formatIdr(rec.book_balance_snapshot),
      mono: true,
    },
    {
      label: "Statement Difference",
      value: formatSignedIdr(rec.difference_amount),
      mono: true,
      tone: hasVariance ? "warning" : "positive",
    },
    {
      label: "Total Credits",
      value: formatIdr(lineStats.totalCredit),
      mono: true,
      tone: lineStats.totalCredit > 0 ? "positive" : "muted",
    },
    {
      label: "Total Debits",
      value: formatIdr(lineStats.totalDebit),
      mono: true,
      tone: lineStats.totalDebit > 0 ? "default" : "muted",
    },
  ];

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Reconciliation No.",
      value: rec.reconciliation_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge
          tone={RECONCILIATION_STATUS_TONES[rec.status] ?? "surface"}
          mono={false}
        >
          {formatEnumLabel(rec.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Statement Date",
      value: formatDateId(rec.statement_date),
      mono: true,
      tone: rec.statement_date ? "default" : "muted",
    },
    {
      label: "Matched Lines",
      value: `${rec.matched_count} / ${rec.lines.length}`,
      mono: true,
    },
    ...(rec.coa_code
      ? [
          {
            label: "Account COA",
            value: rec.coa_name ? `${rec.coa_code} · ${rec.coa_name}` : rec.coa_code,
            mono: true,
          },
        ]
      : []),
    ...(rec.reconciled_by_name
      ? [
          {
            label: "Prepared By",
            value: rec.reconciled_by_name,
            avatar: { name: rec.reconciled_by_name },
          },
        ]
      : []),
    ...(rec.approved_by_name
      ? [{ label: "Approved By", value: rec.approved_by_name }]
      : []),
    ...(rec.adjustment_journal
      ? [
          {
            label: "Adjustment Journal",
            value: (
              <Link
                href={`/finance/journals/${rec.adjustment_journal.id}`}
                className="text-accent hover:underline"
              >
                {rec.adjustment_journal.journal_number}
              </Link>
            ),
            mono: true,
          },
        ]
      : rec.approval_item_id
        ? [
            {
              label: "Approval Ticket",
              value: (
                <Link
                  href={`/approvals/${rec.approval_item_id}`}
                  className="text-accent hover:underline"
                >
                  Open Approval →
                </Link>
              ),
            },
          ]
        : []),
  ];

  const auditEntries: ErpDocumentAuditEntry[] = [
    ...(rec.reconciled_by_name
      ? [
          {
            label: "Prepared",
            actor: rec.reconciled_by_name,
            timestamp: rec.statement_date,
          },
        ]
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
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Statement Ending Balance"
          total={rec.statement_ending_balance}
          totalTone={isCancelled ? "muted" : "default"}
          summaryText={
            hasVariance
              ? `Variance ${formatSignedIdr(rec.difference_amount)}`
              : "Balanced · Zero variance"
          }
          breakdownRows={breakdownRows}
        />

        {rec.lines.length > 0 ? (
          <ErpDetailSettlementBar
            label="Line Matching"
            paidAmount={rec.matched_count}
            totalAmount={rec.lines.length}
          />
        ) : null}
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Reconciliation Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={auditEntries}
          timeline={rec.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
