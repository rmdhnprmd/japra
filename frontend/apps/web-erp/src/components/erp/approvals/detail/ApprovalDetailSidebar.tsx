"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { Lock, ShieldCheck } from "lucide-react";
import { ApprovalDecisionForm } from "@/components/erp/approvals/actions/ApprovalDecisionForm";
import { ApprovalResubmitCard } from "@/components/erp/approvals/actions/ApprovalResubmitCard";
import {
  APPROVAL_STATUS_TONE,
  buildApprovalAuditEntries,
} from "@/components/erp/approvals/approvalDisplayUtils";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { formatSlaTimestamp } from "@/components/erp/shared/sla/slaUtils";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import type { useApprovalDetail } from "./useApprovalDetail";

type ApprovalDetailState = ReturnType<typeof useApprovalDetail>;

export function ApprovalDetailSidebar({
  item,
  vm,
}: {
  item: ApprovalItemDto;
  vm: ApprovalDetailState;
}) {
  const { feedback, isTa, isPending, runMutation, canDecide, subscriptionReadOnly, devAuditorToken } =
    vm;

  const branchLabel = item.branch_code
    ? `${item.branch_code}${item.branch_name ? ` · ${item.branch_name}` : ""}`
    : (item.branch_name ?? "HQ");

  const dueLabel =
    formatSlaTimestamp(item.sla_due_at, item.branch_timezone) ?? formatDateTimeId(item.sla_due_at);

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={APPROVAL_STATUS_TONE[item.status] ?? "surface"} className="px-2">
          {formatEnumLabel(item.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Submitted By",
      value: item.maker_name,
      avatar: {
        src: item.maker_avatar_data_url,
        name: item.maker_name,
      },
    },
    {
      label: "Branch",
      value: branchLabel,
    },
    {
      label: "SLA Due",
      value: dueLabel,
      mono: true,
      tone: item.is_overdue ? "danger" : "default",
    },
  ];

  const showGovernanceAlerts = Boolean(subscriptionReadOnly || devAuditorToken);

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <p className="text-[11.5px] font-medium text-muted">Submitted Amount</p>
        <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
          {formatIdr(item.amount)}
        </p>
        <p className="mt-1 font-mono text-[11px] tabular-nums text-muted">
          Tier {item.tier_level} · Version v{item.version} · {formatEnumLabel(item.subject_type)}
        </p>

        <ErpDetailSpecList
          rows={specRows}
          className="mt-4 border-t border-line/70 pt-3.5"
        />
      </ErpDetailRailSection>

      {showGovernanceAlerts ? (
        <ErpDetailRailSection className="space-y-3">
          {subscriptionReadOnly ? (
            <ErpGovernanceNote icon={Lock} tone="warning" title="Read-Only Workspace">
              Approval decisions are disabled until the workspace subscription is restored.
            </ErpGovernanceNote>
          ) : null}

          {devAuditorToken ? (
            <ErpGovernanceNote icon={ShieldCheck} tone="accent" title="Dev Auditor Oversight Token">
              <code className="font-mono text-xs font-semibold text-ink">{devAuditorToken}</code>
            </ErpGovernanceNote>
          ) : null}
        </ErpDetailRailSection>
      ) : null}

      {canDecide && !subscriptionReadOnly ? (
        <ErpDetailRailSection>
          <ApprovalDecisionForm
            key={`decision-${item.id}-${item.version}`}
            item={item}
            isTa={isTa}
            isPending={isPending}
            variant="sheet"
            runMutation={runMutation}
            onBeforeAction={() => {
              feedback.clearFeedback();
              vm.setDevAuditorToken(null);
            }}
            onError={feedback.handleApiError}
            onValidationError={feedback.setErrorMessage}
            onCompleted={async (message, auditorToken) => {
              feedback.setNotice(message);
              vm.setDevAuditorToken(auditorToken ?? null);
              await vm.reload();
            }}
          />
        </ErpDetailRailSection>
      ) : null}

      {item.can_resubmit && !subscriptionReadOnly ? (
        <ErpDetailRailSection>
          <ApprovalResubmitCard
            key={`resubmit-${item.id}-${item.version}`}
            item={item}
            isPending={isPending}
            variant="sheet"
            runMutation={runMutation}
            onError={feedback.handleApiError}
            onCompleted={async (message) => {
              feedback.setNotice(message);
              await vm.reload();
            }}
          />
        </ErpDetailRailSection>
      ) : null}

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildApprovalAuditEntries(item)}
          timeline={item.timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
