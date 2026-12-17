"use client";

import type { ApprovalDateRangePreset } from "@japra/api-contract";
import { CheckCheck } from "lucide-react";
import { Suspense } from "react";
import { ApprovalDetailDrawer } from "@/components/erp/approvals/detail/ApprovalDetailDrawer";
import { ApprovalsBanners } from "@/components/erp/approvals/inbox/ApprovalsBanners";
import { APPROVAL_DATE_PRESET_OPTIONS } from "@/components/erp/approvals/inbox/approvalsInboxControls";
import { ApprovalsTable } from "@/components/erp/approvals/inbox/ApprovalsTable";
import { SubmitApprovalModal } from "@/components/erp/approvals/actions/SubmitApprovalModal";
import { useApprovalsInbox } from "@/components/erp/approvals/inbox/useApprovalsInbox";
import {
  ErpButton, ErpCtaPillButton, ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTablePaginationProvider } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTabBar } from "@/components/erp/shared/navigation/ErpTabBar";

function ApprovalsInboxContent() {
  const inbox = useApprovalsInbox();
  const { feedback, data, activeTab } = inbox;

  return (
    <div>
      <ErpPageHeader
        icon="approvals"
        showClock
        title={inbox.isApprover ? "Multi-Tier Approvals & SoD" : "My Submissions"}
        description={
          inbox.isApprover ? (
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
          ) : (
            "Track your submitted documents, monitor review progress, and resubmit items when changes are requested."
          )
        }
      />

      <ErpTabBar
        variant="folder"
        ariaLabel={inbox.isApprover ? "Approval inbox tabs" : "My submissions tabs"}
        activeKey={activeTab}
        onChange={inbox.selectTab}
        items={inbox.tabs}
        actions={
          inbox.isApprover && inbox.selectedCount > 0 ? (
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

      <ErpPageSheet sheetClassName="space-y-5">
        <ErpTabBar
          ariaLabel="Filter approval items"
          activeKey={inbox.listFilter.statusFilter}
          onChange={inbox.listFilter.setStatusFilter}
          items={inbox.listFilter.statusTabs}
          actions={
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
              <ErpRefreshButton
                refreshing={inbox.loading || inbox.isPending}
                onClick={() => void inbox.loadInbox(activeTab)}
                rounded="xl"
                className="size-9 px-0"
                toastMessage="Approvals refreshed"
                toastId="erp-approvals-refresh"
              />
              <ErpCtaPillButton onClick={() => inbox.setShowSubmitModal(true)}>
                <span>Doc</span>
              </ErpCtaPillButton>
              {inbox.showDateFilter ? (
                <ErpSelect
                  id="approvals-date-range"
                  name="approvals-date-range"
                  aria-label="Filter by date range"
                  sizeVariant="compact"
                  rounded="xl"
                  noMargin
                  value={inbox.datePreset}
                  onChange={(e) => inbox.setDatePreset(e.target.value as ApprovalDateRangePreset)}
                  className="w-auto min-w-[8.5rem] rounded-full px-3"
                >
                  {APPROVAL_DATE_PRESET_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </ErpSelect>
              ) : null}
              <ErpSearchInput
                id="approvals-search"
                name="approvals-search"
                aria-label="Search approvals"
                value={inbox.listFilter.search}
                onChange={(e) => inbox.listFilter.setSearch(e.target.value)}
                placeholder="Search document, party, or submitter..."
                containerClassName="min-w-0 w-full sm:w-64"
              />
            </div>
          }
        />

        <ApprovalsBanners
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          onDismissError={() => feedback.setErrorMessage(null)}
          notice={feedback.notice}
          onDismissNotice={() => feedback.setNotice(null)}
          devAuditorToken={inbox.devAuditorToken}
          bulkSummary={inbox.bulkSummary}
          subscriptionReadOnly={Boolean(data?.subscription_read_only)}
        />

        <ErpTablePaginationProvider
          value={{
            pagination: inbox.paginationMeta,
            onPageChange: inbox.onPageChange,
            onPerPageChange: inbox.onPerPageChange,
            disabled: inbox.loading || inbox.isPending,
          }}
        >
          <ApprovalsTable
            items={inbox.listFilter.filteredItems}
            activeTab={activeTab}
            sortKey={inbox.activeSort.sort}
            sortDir={inbox.activeSort.dir}
            onToggleSort={inbox.onToggleSort}
            loading={inbox.loading}
            hasData={Boolean(data)}
            isFiltered={inbox.listFilter.isFiltered}
            showBulkSelect={inbox.isApprover}
            selectedIds={inbox.selectedIds}
            onToggleSelect={(id, checked) =>
              inbox.setSelectedIds((prev) => ({ ...prev, [id]: checked }))
            }
            onInspect={(item) => inbox.detailDrawer.openWith(item)}
          />
        </ErpTablePaginationProvider>
      </ErpPageSheet>

      <ApprovalDetailDrawer
        open={inbox.detailDrawer.open}
        item={inbox.detailDrawer.target}
        isTa={inbox.isTa}
        isApprover={inbox.isApprover}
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
