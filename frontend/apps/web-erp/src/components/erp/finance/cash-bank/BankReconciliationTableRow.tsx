"use client";

import type { BankReconciliationDto } from "@japra/api-contract";
import Link from "next/link";
import { getReconciliationMeta } from "@/components/erp/finance/cash-bank/cashBankUtils";
import { RECONCILIATION_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface BankReconciliationTableRowProps {
  reconciliation: BankReconciliationDto;
}

/**
 * Desktop row for the Bank Reconciliations table.
 */
export function BankReconciliationTableRow({ reconciliation: rec }: BankReconciliationTableRowProps) {
  const meta = getReconciliationMeta(rec);

  return (
    <tr className="transition-colors duration-150 hover:bg-surface-2/40">
      <td className="py-3.5 pl-4 pr-3 align-middle">
        <Link
          href={meta.detailHref}
          className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
        >
          {rec.reconciliation_number}
        </Link>
        <p className="mt-0.5 max-w-[16rem] truncate text-xs text-muted">
          {rec.account_name ?? "Bank account"}
        </p>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 align-middle text-xs text-ink/85">
        {formatDateId(rec.statement_date)}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle font-mono text-[12.5px] tabular-nums text-ink">
        {formatIdr(rec.statement_ending_balance)}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle font-mono text-[12.5px] tabular-nums text-muted">
        {formatIdr(rec.book_balance_snapshot)}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle font-mono text-[12.5px] font-semibold tabular-nums">
        {meta.hasVariance ? (
          <span className="text-danger">{formatIdr(rec.difference_amount)}</span>
        ) : (
          <span className="font-sans text-xs font-medium text-positive">Balanced</span>
        )}
      </td>
      <td className="px-3 py-3.5 align-middle">
        <div className="w-24">
          <p className="text-xs tabular-nums text-ink/85">
            {meta.matchedCount}
            <span className="text-muted"> / {meta.lineCount} matched</span>
          </p>
          <ErpProgressBar
            className="mt-1.5"
            height="xs"
            trackTone="line"
            tone="positive"
            max={Math.max(meta.lineCount, 1)}
            value={meta.matchedCount}
            hideEmptyFill
          />
        </div>
      </td>
      <td className="whitespace-nowrap py-3.5 pl-3 pr-4 text-right align-middle">
        <ErpStatusBadge tone={RECONCILIATION_STATUS_TONES[rec.status] ?? "surface"} mono={false}>
          {formatEnumLabel(rec.status)}
        </ErpStatusBadge>
      </td>
    </tr>
  );
}
