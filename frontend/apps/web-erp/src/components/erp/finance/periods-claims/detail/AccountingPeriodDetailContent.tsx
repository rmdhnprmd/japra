"use client";

import type { AccountingPeriodDetailDto } from "@japra/api-contract";
import { Building2, Calendar, History, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { PeriodPreLockChecklistCard } from "@/components/erp/finance/periods-claims/PeriodPreLockChecklistCard";
import { PeriodReopenPanel } from "@/components/erp/finance/periods-claims/PeriodReopenPanel";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailRail,
  ErpDetailRailSection,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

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
    <ErpDetailRail>
      {period.reopen_reason ? (
        <ErpDetailRailSection>
          <ErpCallout tone="neutral" size="sm">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Latest Reopen Justification
              </p>
              <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{period.reopen_reason}</p>
            </div>
          </ErpCallout>
        </ErpDetailRailSection>
      ) : null}

      {period.compliance_clearance_notes ? (
        <ErpDetailRailSection>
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
        </ErpDetailRailSection>
      ) : null}

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={entries}
          timeline={period.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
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
  const reopenSubvalue =
    period.reopen_window_ends_at && period.status === "REOPENED_48H"
      ? `Window ends ${formatDateTimeId(period.reopen_window_ends_at)}`
      : period.reopen_count >= 2
        ? "Next reopen requires Platform Compliance SLA"
        : undefined;

  return (
    <ErpSplitFormCanvas>
      <ErpSplitFormSection title="Period Overview">
        <ErpDetailFieldGrid>
          <ErpDetailField icon={Calendar} label="Period" mono>
            <p>{formatYearMonth(period.period_year_month)}</p>
            <p className="mt-0.5 text-xs font-normal text-muted">{period.period_year_month}</p>
          </ErpDetailField>

          <ErpDetailField icon={Building2} label="Branch">
            <p>{period.branch_name ?? "Branch"}</p>
            {period.branch_code ? (
              <p className="mt-0.5 font-mono text-xs font-normal text-muted">
                {period.branch_code}
              </p>
            ) : null}
          </ErpDetailField>

          <ErpDetailField icon={History} label="Reopen History">
            <p className="font-mono tabular-nums">Count: {period.reopen_count}</p>
            {reopenSubvalue ? (
              <p className="mt-0.5 text-xs font-normal text-muted">{reopenSubvalue}</p>
            ) : null}
          </ErpDetailField>

          <ErpDetailField icon={ShieldCheck} label="Active Governance">
            {period.active_approval ? (
              <Link
                href={`/approvals/${period.active_approval.id}`}
                className="text-accent hover:underline"
              >
                {formatEnumLabel(period.active_approval.subject_type)} →
              </Link>
            ) : period.compliance_clearance_status ? (
              formatEnumLabel(period.compliance_clearance_status)
            ) : (
              "No pending approval"
            )}
            {period.locked_by_name ? (
              <p className="mt-0.5 text-xs font-normal text-muted">
                Last locked by {period.locked_by_name}
              </p>
            ) : null}
          </ErpDetailField>
        </ErpDetailFieldGrid>
      </ErpSplitFormSection>

      <ErpSplitFormSection title="Pre-Lock Checklist & Reopen">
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
      </ErpSplitFormSection>
    </ErpSplitFormCanvas>
  );
}
