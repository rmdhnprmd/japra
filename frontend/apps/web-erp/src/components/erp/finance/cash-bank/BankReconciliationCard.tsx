"use client";

import type { BankReconciliationDto } from "@japra/api-contract";
import Link from "next/link";
import { getReconciliationMeta, pluralize } from "@/components/erp/finance/cash-bank/cashBankUtils";
import { RECONCILIATION_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface BankReconciliationCardProps {
  reconciliation: BankReconciliationDto;
}

/**
 * Compact reconciliation card used below the `lg` breakpoint.
 */
export function BankReconciliationCard({ reconciliation: rec }: BankReconciliationCardProps) {
  const meta = getReconciliationMeta(rec);

  return (
    <ErpDocumentCard
      documentNumber={
        <Link href={meta.detailHref} className="text-ink underline-offset-4 hover:underline">
          {rec.reconciliation_number}
        </Link>
      }
      badges={
        <ErpStatusBadge tone={RECONCILIATION_STATUS_TONES[rec.status] ?? "surface"} mono={false}>
          {formatEnumLabel(rec.status)}
        </ErpStatusBadge>
      }
      subtitle={rec.account_name ?? "Bank account"}
      meta={
        <>
          {formatDateId(rec.statement_date)} · Book{" "}
          <span className="font-mono tabular-nums">{formatIdr(rec.book_balance_snapshot)}</span>
        </>
      }
      totalAmount={
        <>
          <span className="mr-1.5 font-sans text-[11px] font-normal text-muted">Statement</span>
          <span className="tabular-nums">{formatIdr(rec.statement_ending_balance)}</span>
        </>
      }
      breakdown={
        meta.hasVariance ? (
          <span className="font-semibold text-danger">
            Variance {formatIdr(rec.difference_amount)}
          </span>
        ) : (
          <span className="text-positive">Balanced</span>
        )
      }
      summarySlot={`${meta.matchedCount} of ${pluralize(meta.lineCount, "line")} matched`}
      detailHref={meta.detailHref}
    />
  );
}
