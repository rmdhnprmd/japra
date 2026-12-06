"use client";

import type { AccountingPeriodDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { PeriodPreLockChecklistCard } from "@/components/erp/finance/periods-claims/PeriodPreLockChecklistCard";
import { PeriodReopenPanel } from "@/components/erp/finance/periods-claims/PeriodReopenPanel";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

export function buildAccountingPeriodMetaItems(
  period: AccountingPeriodDetailDto,
): ErpDocumentMetaItem[] {
  return [
    {
      label: "Period",
      value: formatYearMonth(period.period_year_month),
      subvalue: period.period_year_month,
      mono: true,
    },
    {
      label: "Branch",
      value: period.branch_name ?? "Branch",
      subvalue: period.branch_code ?? undefined,
    },
    {
      label: "Reopen History",
      value: `Count: ${period.reopen_count}`,
      subvalue:
        period.reopen_window_ends_at && period.status === "REOPENED_48H"
          ? `Window ends ${formatDateTimeId(period.reopen_window_ends_at)}`
          : period.reopen_count >= 2
            ? "Next reopen requires Platform Compliance SLA"
            : undefined,
    },
    {
      label: "Active Governance",
      value: period.active_approval ? (
        <Link href={`/approvals/${period.active_approval.id}`} className="text-accent hover:underline">
          {formatEnumLabel(period.active_approval.subject_type)} →
        </Link>
      ) : period.compliance_clearance_status ? (
        formatEnumLabel(period.compliance_clearance_status)
      ) : (
        "No pending approval"
      ),
      subvalue: period.locked_by_name ? `Last locked by ${period.locked_by_name}` : undefined,
    },
  ];
}

export function AccountingPeriodDetailSidebar({ period }: { period: AccountingPeriodDetailDto }) {
  const entries: ErpDocumentAuditEntry[] = [
    ...(period.locked_at
      ? [
          {
            label: "Locked",
            actor: period.locked_by_name ?? "Locked",
            timestamp: period.locked_at,
          },
        ]
      : []),
    ...(period.reopen_requested_at
      ? [
          {
            label: "Reopen Requested",
            actor: period.reopen_requested_by_name ?? "Requested",
            timestamp: period.reopen_requested_at,
          },
        ]
      : []),
    ...(period.compliance_decided_at
      ? [
          {
            label: "Compliance Decision",
            actor: period.compliance_decided_by_name ?? "Platform Compliance Officer",
            timestamp: period.compliance_decided_at,
            statusHint: period.compliance_clearance_status
              ? formatEnumLabel(period.compliance_clearance_status)
              : undefined,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {period.reopen_reason ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Latest Reopen Justification
            </p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{period.reopen_reason}</p>
          </div>
        </ErpCallout>
      ) : null}

      {period.compliance_clearance_notes ? (
        <ErpCallout
          tone={period.status === "REOPEN_REJECTED_BY_COMPLIANCE" ? "danger" : "warning"}
          size="sm"
        >
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">
              Platform Compliance Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap text-xs">{period.compliance_clearance_notes}</p>
          </div>
        </ErpCallout>
      ) : null}

      <ErpDocumentAuditCard entries={entries} timeline={period.audit_timeline} />
    </div>
  );
}

export function AccountingPeriodDetailContent({
  period,
  canRequestReopen,
  submitting,
  onRequestReopen,
}: {
  period: AccountingPeriodDetailDto;
  canRequestReopen: boolean;
  submitting: boolean;
  onRequestReopen: (reason: string) => Promise<void>;
}) {
  return (
    <div className="space-y-4">
      <PeriodPreLockChecklistCard guards={period.pre_lock_guards} />

      {period.status === "LOCKED" && canRequestReopen && !period.active_approval ? (
        <PeriodReopenPanel
          periodId={period.id}
          reopenCount={period.reopen_count}
          submitting={submitting}
          onRequestReopen={onRequestReopen}
        />
      ) : null}
    </div>
  );
}
