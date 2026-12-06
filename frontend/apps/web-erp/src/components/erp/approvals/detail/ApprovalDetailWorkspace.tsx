"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import { APPROVAL_STATUS_TONE } from "@/components/erp/approvals/approvalDisplayUtils";
import { ApprovalDetailOverviewSection } from "@/components/erp/approvals/detail/ApprovalDetailOverviewSection";
import { ApprovalDetailSidebar } from "@/components/erp/approvals/detail/ApprovalDetailSidebar";
import { ApprovalSubjectDetailsCard } from "@/components/erp/approvals/detail/ApprovalSubjectDetailsCard";
import { useApprovalDetail } from "@/components/erp/approvals/detail/useApprovalDetail";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSlaWidget } from "@/components/erp/shared/sla/ErpSlaWidget";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface ApprovalDetailWorkspaceProps {
  approvalId: string;
}

export function ApprovalDetailWorkspace({ approvalId }: ApprovalDetailWorkspaceProps) {
  const vm = useApprovalDetail(approvalId);
  const { item, trace, feedback } = vm;

  return (
    <ErpSplitDetailShell
      backHref={vm.backHref}
      backLabel={vm.backLabel}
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
            aria-label="Refresh approval details"
            title="Refresh"
            className="w-8 px-0"
          >
            <RefreshCw className="size-3.5" aria-hidden />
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
      topBand={
        trace ? (
          <ErpDocumentTraceWidget trace={trace} title="Approval Trace" variant="sheet" />
        ) : item?.sla ? (
          <ErpSlaWidget
            sla={item.sla}
            hideApprovalLink
            variant="sheet"
            className="border-b-0 pb-0"
          />
        ) : null
      }
      mainCanvas={
        item ? (
          <ErpSplitFormCanvas>
            <ApprovalDetailOverviewSection item={item} />
            {item.subject_details ? (
              <section className="py-7 first:pt-0 last:pb-0">
                <ApprovalSubjectDetailsCard details={item.subject_details} variant="sheet" />
              </section>
            ) : null}
          </ErpSplitFormCanvas>
        ) : null
      }
      dossierRail={item ? <ApprovalDetailSidebar item={item} vm={vm} /> : undefined}
      railWidth="wide"
    />
  );
}
