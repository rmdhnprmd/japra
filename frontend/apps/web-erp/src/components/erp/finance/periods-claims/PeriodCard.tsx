"use client";

import type { AccountingPeriodDto } from "@japra/api-contract";
import Link from "next/link";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  buildPeriodQuickActions,
  PERIODS_CLAIMS_ROUTES,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { PERIOD_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

interface PeriodCardProps {
  period: AccountingPeriodDto;
  canDirectLock: boolean;
  canRequestLock: boolean;
  submitting: boolean;
  onLockPeriod: (periodId: string) => Promise<boolean>;
  onRequestLock: (periodId: string) => Promise<boolean>;
}

export function PeriodCard({
  period,
  canDirectLock,
  canRequestLock,
  submitting,
  onLockPeriod,
  onRequestLock,
}: PeriodCardProps) {
  const detailHref = PERIODS_CLAIMS_ROUTES.periodDetail(period.id);
  const quickActions = buildPeriodQuickActions({
    period,
    canDirectLock,
    canRequestLock,
    submitting,
    onLockPeriod,
    onRequestLock,
  });

  const windowHint =
    period.reopen_window_ends_at && period.status === "REOPENED_48H"
      ? ` · 48h Window ends ${formatDateTimeId(period.reopen_window_ends_at)}`
      : "";
  const complianceHint = period.compliance_clearance_status
    ? ` · Compliance: ${formatEnumLabel(period.compliance_clearance_status)}`
    : "";

  return (
    <ErpDocumentCard
      documentNumber={
        <Link href={detailHref} className="hover:underline">
          {formatYearMonth(period.period_year_month)}
        </Link>
      }
      badges={
        <ErpStatusBadge tone={PERIOD_STATUS_TONES[period.status] ?? "surface"} mono={false}>
          {formatEnumLabel(period.status)}
        </ErpStatusBadge>
      }
      subtitle={`${period.branch_name ?? "Branch"} · ${period.period_year_month}`}
      meta={
        period.locked_at
          ? `Locked at ${formatDateTimeId(period.locked_at)}`
          : period.reopen_count >= 2
            ? "Next reopen requires Platform Compliance SLA"
            : "0-Override Pre-Lock Guard Ready"
      }
      summarySlot={`Reopen count: ${period.reopen_count}${windowHint}${complianceHint}`}
      quickActions={quickActions}
      quickActionsAriaLabel={`Actions for period ${period.period_year_month}`}
      detailHref={detailHref}
    />
  );
}
