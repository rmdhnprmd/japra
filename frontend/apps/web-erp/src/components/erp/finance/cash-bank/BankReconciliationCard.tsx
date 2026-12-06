"use client";

import type { BankReconciliationDto } from "@japra/api-contract";
import Link from "next/link";
import { RECONCILIATION_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface BankReconciliationCardProps {
  reconciliation: BankReconciliationDto;
}

export function BankReconciliationCard({ reconciliation: rec }: BankReconciliationCardProps) {
  const matchedCount = rec.lines.filter((line) => line.is_matched).length;
  const hasVariance = Math.abs(rec.difference_amount) >= 0.01;
  const detailHref = `/finance/cash-bank/reconciliations/${rec.id}`;

  return (
    <ErpDocumentCard
      documentNumber={
        <Link href={detailHref} className="hover:underline">
          {rec.reconciliation_number}
        </Link>
      }
      badges={
        <ErpStatusBadge tone={RECONCILIATION_STATUS_TONES[rec.status] ?? "surface"} mono={false}>
          {formatEnumLabel(rec.status)}
        </ErpStatusBadge>
      }
      subtitle={`${rec.account_name ?? "Bank Account"}${rec.branch_name ? ` · ${rec.branch_name}` : ""}`}
      meta={`Statement ${formatDateId(rec.statement_date)} · Book ${formatIdr(rec.book_balance_snapshot)}`}
      totalAmount={formatIdr(rec.statement_ending_balance)}
      breakdown={
        hasVariance ? (
          <span className="font-semibold text-danger-ink">
            Diff {formatIdr(rec.difference_amount)}
          </span>
        ) : (
          "Zero variance"
        )
      }
      summarySlot={`${rec.lines.length} ${rec.lines.length === 1 ? "line" : "lines"} · ${matchedCount} matched`}
      detailHref={detailHref}
    />
  );
}
