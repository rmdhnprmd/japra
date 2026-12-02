"use client";

import { CheckCheck, RefreshCw } from "lucide-react";
import { Suspense } from "react";
import { ApprovalDetailDrawer } from "@/components/erp/approvals/detail/ApprovalDetailDrawer";
import { ApprovalsBanners } from "@/components/erp/approvals/inbox/ApprovalsBanners";
import { ApprovalsTable } from "@/components/erp/approvals/inbox/ApprovalsTable";
import { SubmitApprovalModal } from "@/components/erp/approvals/actions/SubmitApprovalModal";
import { useApprovalsInbox } from "@/components/erp/approvals/inbox/useApprovalsInbox";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTabBar } from "@/components/erp/shared/navigation/ErpTabBar";

function ApprovalsInboxContent() {
  const inbox = useApprovalsInbox();
  const { feedback, data, activeTab } = inbox;

  return (
    <div>
      <ErpPageHeader
        icon="approvals"
        showSearch
        title="Multi-Tier Approvals & SoD"
        description={
          <>
            {inbox.isTa || inbox.isDeputy ? (
              <>
                The <strong>Needs my decision</strong> tab ignores the sidebar branch filter so every escalation stays visible.{" "}
              </>
            ) : (
              <>Displays your branch queue and escalated submissions. </>
            )}
            Bulk Approve applies only to 5 low-risk criteria (≤ 10% of the Manager Limit).
          </>
        }
        actions={
          <>
            <ErpButton
              variant="secondary"
              size="sm"
              rounded="full"
              onClick={() => inbox.loadInbox(activeTab)}
              disabled={inbox.loading || inbox.isPending}
              className="h-9 border-line/80 bg-surface/85 px-3.5 shadow-xs backdrop-blur-sm hover:-translate-y-px hover:border-line-strong hover:bg-surface"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              <span>Refresh</span>
            </ErpButton>
            <ErpButton
              variant="cta"
              size="sm"
              rounded="full"
              onClick={() => inbox.setShowSubmitModal(true)}
              className="h-9 gap-2 pl-2 pr-4 shadow-[0_8px_20px_-10px_rgba(17,18,21,0.55)] hover:-translate-y-px hover:bg-[var(--cta-hover)] hover:opacity-100 active:translate-y-0"
            >
              <span className="inline-flex size-5 items-center justify-center rounded-full bg-[var(--erp-lime)] text-[var(--erp-lime-ink)]">
                <ErpSolidIcon name="plus" solid={false} className="size-3.5" />
              </span>
              <span>Submit Document</span>
            </ErpButton>
          </>
        }
      />

      <ErpTabBar
        variant="folder"
        ariaLabel="Approval inbox tabs"
        activeKey={activeTab}
        onChange={inbox.selectTab}
        items={inbox.tabs}
        actions={
          inbox.selectedCount > 0 ? (
            <ErpButton
              variant="positive"
              size="sm"
              rounded="lg"
              disabled={inbox.isPending || Boolean(data?.subscription_read_only)}
              onClick={inbox.handleBulkApprove}
              className="min-h-9 border border-positive/40 bg-tint-mint px-3.5 text-[var(--tint-ink-mint)] hover:opacity-90"
            >
              <CheckCheck className="size-4" aria-hidden />
              <span>Bulk Approve ({inbox.selectedCount})</span>
            </ErpButton>
          ) : null
        }
      />

      <div className="space-y-5 pt-5 lg:pt-6">
        <ApprovalsBanners
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
          devAuditorToken={inbox.devAuditorToken}
          bulkSummary={inbox.bulkSummary}
          subscriptionReadOnly={Boolean(data?.subscription_read_only)}
        />

        <ApprovalsTable
          items={data?.items ?? []}
          loading={inbox.loading}
          hasData={Boolean(data)}
          selectedIds={inbox.selectedIds}
          onToggleSelect={(id, checked) =>
            inbox.setSelectedIds((prev) => ({ ...prev, [id]: checked }))
          }
          onInspect={(item) => inbox.detailDrawer.openWith(item)}
        />
      </div>

      <ApprovalDetailDrawer
        open={inbox.detailDrawer.open}
        item={inbox.detailDrawer.target}
        isTa={inbox.isTa}
        onClose={inbox.detailDrawer.close}
        onExited={inbox.detailDrawer.clear}
        onBeforeAction={inbox.clearAllAlerts}
        onError={feedback.handleApiError}
        onValidationError={feedback.setErrorMessage}
        onCompleted={async (message, auditorToken) => {
          feedback.setNotice(message);
          inbox.setDevAuditorToken(auditorToken ?? null);
          inbox.detailDrawer.close();
          await inbox.loadInbox(activeTab);
        }}
      />

      <SubmitApprovalModal
        open={inbox.showSubmitModal}
        selectedBranchId={inbox.selectedBranchId}
        onClose={() => inbox.setShowSubmitModal(false)}
        onBeforeSubmit={inbox.clearAllAlerts}
        onError={feedback.handleApiError}
        onSubmitted={async () => {
          feedback.setNotice("Document submitted to the Approval Inbox.");
          inbox.setShowSubmitModal(false);
          await inbox.loadInbox(activeTab);
        }}
      />
    </div>
  );
}

export default function ApprovalsInboxPage() {
  return (
    <Suspense fallback={<ErpStatusBox message="Loading Approval Inbox..." />}>
      <ApprovalsInboxContent />
    </Suspense>
  );
}
