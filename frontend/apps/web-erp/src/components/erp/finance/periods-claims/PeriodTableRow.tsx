"use client";

import type { AccountingPeriodDto } from "@japra/api-contract";
import Link from "next/link";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  buildPeriodQuickActions,
  PERIODS_CLAIMS_ROUTES,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { PERIOD_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

interface PeriodTableRowProps {
  period: AccountingPeriodDto;
  canDirectLock: boolean;
  canRequestLock: boolean;
  submitting: boolean;
  onLockPeriod: (periodId: string) => Promise<boolean>;
  onRequestLock: (periodId: string) => Promise<boolean>;
}

/**
 * Desktop ledger row for an Accounting Period record.
 */
export function PeriodTableRow({
  period,
  canDirectLock,
  canRequestLock,
  submitting,
  onLockPeriod,
  onRequestLock,
}: PeriodTableRowProps) {
  const detailHref = PERIODS_CLAIMS_ROUTES.periodDetail(period.id);
  const quickActions = buildPeriodQuickActions({
    period,
    canDirectLock,
    canRequestLock,
    submitting,
    onLockPeriod,
    onRequestLock,
  });

  const lockOrWindowText = period.locked_at
    ? `Locked ${formatDateTimeId(period.locked_at)}`
    : period.reopen_window_ends_at && period.status === "REOPENED_48H"
      ? `48h window ends ${formatDateTimeId(period.reopen_window_ends_at)}`
      : "0-Override Pre-Lock Guard Ready";

  const complianceSubtext = period.compliance_clearance_status
    ? `Compliance: ${formatEnumLabel(period.compliance_clearance_status)}`
    : period.reopen_count >= 2
      ? "Next reopen requires Compliance SLA"
      : null;

  return (
    <tr className="transition-colors duration-150 hover:bg-surface-2/40">
      <td className="py-3.5 pl-4 pr-3 align-middle">
        <Link
          href={detailHref}
          className="whitespace-nowrap text-[13px] font-semibold text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
        >
          {formatYearMonth(period.period_year_month)}
        </Link>
        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted">
          {period.period_year_month}
        </p>
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 align-middle text-xs text-ink/85">
        {period.branch_name ?? "Branch"}
      </td>

      <td className="px-3 py-3.5 align-middle text-xs text-ink/85">
        <span>{lockOrWindowText}</span>
        {complianceSubtext ? (
          <p className="mt-0.5 text-[11px] text-muted">{complianceSubtext}</p>
        ) : null}
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 align-middle font-mono text-xs tabular-nums text-muted">
        {period.reopen_count}
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle">
        <ErpStatusBadge tone={PERIOD_STATUS_TONES[period.status] ?? "surface"} mono={false}>
          {formatEnumLabel(period.status)}
        </ErpStatusBadge>
      </td>

      <td className="w-12 whitespace-nowrap py-3.5 pl-2 pr-4 text-right align-middle">
        {quickActions.length > 0 ? (
          <ErpRowActionMenu
            ariaLabel={`Actions for period ${period.period_year_month}`}
            items={quickActions}
            disabled={submitting}
          />
        ) : null}
      </td>
    </tr>
  );
}
