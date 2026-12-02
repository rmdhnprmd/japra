"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import { APPROVAL_STATUS_TONE } from "@/components/erp/approvals/approvalDisplayUtils";
import { ApprovalAuditTimeline } from "@/components/erp/approvals/detail/ApprovalAuditTimeline";
import {
  ApprovalDetailSidebar,
  buildApprovalMetaItems,
} from "@/components/erp/approvals/detail/ApprovalDetailSidebar";
import { ApprovalSubjectDetailsCard } from "@/components/erp/approvals/detail/ApprovalSubjectDetailsCard";
import { ApprovalSummaryCard } from "@/components/erp/approvals/detail/ApprovalSummaryCard";
import { useApprovalDetail } from "@/components/erp/approvals/detail/useApprovalDetail";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface ApprovalDetailWorkspaceProps {
  approvalId: string;
}

export function ApprovalDetailWorkspace({ approvalId }: ApprovalDetailWorkspaceProps) {
  const vm = useApprovalDetail(approvalId);
  const { item, trace, feedback } = vm;

  return (
    <ErpDocumentDetailShell
      backHref="/approvals"
      backLabel="Back to Approvals"
      icon="approvals"
      title={item ? (item.subject_reference ?? item.id.slice(0, 8)) : "Approval Details"}
      statusBadge={
        item ? (
          <ErpStatusBadge tone={APPROVAL_STATUS_TONE[item.status] ?? "surface"} className="px-2">
            {formatEnumLabel(item.status)}
          </ErpStatusBadge>
        ) : undefined
      }
      subtitle={
        item
          ? `${formatEnumLabel(item.subject_type)} · Tier ${item.tier_level} · v${item.version}${item.subject_summary ? ` — ${item.subject_summary}` : ""}`
          : undefined
      }
      headerActions={
        <>
          {vm.sourceHref ? (
            <ErpLinkButton
              href={vm.sourceHref}
              variant="secondary"
              size="sm"
              rounded="lg"
              className="gap-1.5"
            >
              <span>Open Document</span>
              <ExternalLink className="size-3.5" aria-hidden />
            </ErpLinkButton>
          ) : null}
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="lg"
            disabled={vm.loading || vm.isPending}
            onClick={() => {
              void vm.reload();
            }}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            <span>Refresh</span>
          </ErpButton>
        </>
      }
      loading={vm.loading}
      notFound={vm.notFound}
      notFoundMessage="The requested approval item could not be found or is outside your current branch scope."
      errorMessage={feedback.errorMessage}
      notice={feedback.notice}
      blockPayload={feedback.blockPayload}
      onDismissBlock={() => feedback.setBlockPayload(null)}
      onRetry={() => {
        void vm.reload();
      }}
      traceSlot={trace ? <ErpDocumentTraceWidget trace={trace} title="Approval Trace" /> : null}
      metadataItems={buildApprovalMetaItems(item)}
      sidebar={item ? <ApprovalDetailSidebar item={item} vm={vm} /> : undefined}
    >
      {item ? (
        <>
          <ApprovalSummaryCard item={item} />
          <ApprovalSubjectDetailsCard details={item.subject_details} />
          <ApprovalAuditTimeline timeline={item.timeline} />
        </>
      ) : null}
    </ErpDocumentDetailShell>
  );
}
