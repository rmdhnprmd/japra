"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { ClipboardCheck } from "lucide-react";
import { ApprovalDecisionForm } from "@/components/erp/approvals/actions/ApprovalDecisionForm";
import { ApprovalResubmitCard } from "@/components/erp/approvals/actions/ApprovalResubmitCard";
import { formatApprovalSlaStatus } from "@/components/erp/approvals/approvalDisplayUtils";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import type { useApprovalDetail } from "./useApprovalDetail";

type ApprovalDetailState = ReturnType<typeof useApprovalDetail>;

export function buildApprovalMetaItems(item: ApprovalItemDto | null): ErpDocumentMetaItem[] {
  if (!item) return [];
  return [
    {
      label: "Submitted Amount",
      value: formatIdr(item.amount),
      subvalue: `Tier ${item.tier_level} · Version v${item.version}`,
      mono: true,
    },
    {
      label: "Submitter & Branch",
      value: item.maker_name,
      subvalue: item.branch_code
        ? `${item.branch_code}${item.branch_name ? ` · ${item.branch_name}` : ""}`
        : "HQ",
    },
    {
      label: "Approval Rule",
      value: item.rule_code ? formatEnumLabel(item.rule_code) : "Standard Workflow",
      subvalue: item.resubmit_count > 0 ? `Resubmit #${item.resubmit_count}` : "Initial submission",
    },
    {
      label: "Age / SLA Target",
      value: formatApprovalSlaStatus(item),
      subvalue: `Due: ${formatDateTimeId(item.sla_due_at)}`,
      mono: true,
    },
  ];
}

export function ApprovalDetailSidebar({
  item,
  vm,
}: {
  item: ApprovalItemDto;
  vm: ApprovalDetailState;
}) {
  const { feedback, isTa, isPending, runMutation, canDecide, subscriptionReadOnly, devAuditorToken } =
    vm;

  return (
    <div className="space-y-4">
      {subscriptionReadOnly ? (
        <ErpCallout tone="warning" size="sm">
          Workspace is in read-only mode. Approval decisions are disabled until the subscription is
          restored.
        </ErpCallout>
      ) : null}

      {devAuditorToken ? (
        <ErpCallout tone="accent" size="sm">
          Dev Auditor Oversight Token:{" "}
          <code className="font-mono font-semibold">{devAuditorToken}</code>
        </ErpCallout>
      ) : null}

      {canDecide && !subscriptionReadOnly ? (
        <ApprovalDecisionForm
          key={`decision-${item.id}-${item.version}`}
          item={item}
          isTa={isTa}
          isPending={isPending}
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
      ) : null}

      {item.can_resubmit && !subscriptionReadOnly ? (
        <ApprovalResubmitCard
          key={`resubmit-${item.id}-${item.version}`}
          item={item}
          isPending={isPending}
          runMutation={runMutation}
          onError={feedback.handleApiError}
          onCompleted={async (message) => {
            feedback.setNotice(message);
            await vm.reload();
          }}
        />
      ) : null}

      {!canDecide && !item.can_resubmit ? (
        <ErpFormSectionCard icon={ClipboardCheck} title="Decision Summary">
          <dl className="mt-3 space-y-2 text-xs">
            <div>
              <dt className="text-[10.5px] text-muted">Status</dt>
              <dd className="mt-0.5 font-semibold text-ink">{formatEnumLabel(item.status)}</dd>
            </div>
            {item.decided_by_name ? (
              <div>
                <dt className="text-[10.5px] text-muted">Decided By</dt>
                <dd className="mt-0.5 font-medium text-ink">{item.decided_by_name}</dd>
              </div>
            ) : null}
            {item.decided_at ? (
              <div>
                <dt className="text-[10.5px] text-muted">Decided At</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-ink">
                  {formatDateTimeId(item.decided_at)}
                </dd>
              </div>
            ) : null}
            {item.decision_notes ? (
              <div>
                <dt className="text-[10.5px] text-muted">Notes</dt>
                <dd className="mt-0.5 text-ink">{item.decision_notes}</dd>
              </div>
            ) : null}
          </dl>
        </ErpFormSectionCard>
      ) : null}
    </div>
  );
}
