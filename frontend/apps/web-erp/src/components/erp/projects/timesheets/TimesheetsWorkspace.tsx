"use client";

import { useSearchParams } from "next/navigation";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ProjectModuleLockedNotice } from "../ProjectModuleLockedNotice";
import { ProjectsModuleSubNav } from "../ProjectsModuleSubNav";
import { TimesheetDecisionModal } from "./TimesheetDecisionModal";
import { TimesheetGridEditor } from "./TimesheetGridEditor";
import { type TimesheetTab } from "./timesheetsDraftUtils";
import { TimesheetsListPanel } from "./TimesheetsListPanel";
import { TimesheetsSummaryView } from "./TimesheetsSummaryView";
import { useTimesheetsWorkspace } from "./useTimesheetsWorkspace";

export function TimesheetsWorkspace() {
  const searchParams = useSearchParams();
  const ws = useTimesheetsWorkspace(searchParams.get("project_id"));

  if (ws.context && !ws.addonEnabled) {
    return <ProjectModuleLockedNotice context={ws.context} title="Project Timesheets" />;
  }

  const summary = ws.timesheetsData?.summary;
  const timesheets = ws.timesheetsData?.timesheets ?? [];
  const submittedOnly = timesheets.filter((t) => t.status === "SUBMITTED");

  return (
    <ErpListWorkspaceShell<TimesheetTab>
      title="Project Timesheets"
      description="Log daily billable and non-billable hours with activity notes, route approvals, and review HR/Finance approved hours."
      subNav={
        <ProjectsModuleSubNav
          onGuardNavigate={(href) => ws.requestIntent({ type: "route", href })}
        />
      }
      headerActions={
        <ErpRefreshButton refreshing={ws.loading} onClick={() => void ws.reload()} />
      }
      tabs={{
        ariaLabel: "Timesheets workspace views",
        activeKey: ws.activeTab,
        onChange: (next) => {
          ws.requestIntent({ type: "tab", tab: next });
        },
        items: [
          { key: "entry", label: "Timesheet Entry" },
          { key: "review", label: "Manager Review", count: submittedOnly.length },
          { key: "summary", label: "Timesheets Summary (Read-Only)" },
        ],
      }}
      feedback={ws.feedback}
      loading={ws.loading}
      loadingMessage="Loading timesheets..."
      beforeContent={
        summary ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <ErpStatCard label="Drafts" value={String(summary.draft_count)} />
            <ErpStatCard label="Submitted / Pending" value={String(summary.submitted_count)} />
            <ErpStatCard label="Approved" value={String(summary.approved_count)} />
            <ErpStatCard label="Logged Billable / Total" value={`${summary.billable_hours.toFixed(1)}h / ${summary.total_hours.toFixed(1)}h`} />
          </div>
        ) : null
      }
      overlays={
        <>
          <TimesheetDecisionModal
            key={ws.reviewTarget?.id ?? "closed"}
            open={Boolean(ws.reviewTarget)}
            timesheet={ws.reviewTarget}
            onClose={() => ws.setReviewTarget(null)}
            onDecided={async (msg) => {
              ws.feedback.setNotice(msg);
              await ws.reload();
            }}
          />
          <ErpSheetConfirmModal
            open={Boolean(ws.pendingLeave)}
            onClose={() => ws.setPendingLeave(null)}
            titleId="timesheets-discard-modal-title"
            subtitle="Unsaved Changes Guard"
            title="Discard unsaved timesheet edits?"
            confirmLabel="Discard Changes"
            onConfirm={ws.confirmDiscardLeave}
          >
            <p className="text-xs leading-relaxed text-muted">
              Your current timesheet grid has unsaved hours or activity notes. Leaving or switching now will discard those edits.
            </p>
          </ErpSheetConfirmModal>
        </>
      }
    >
      {ws.activeTab === "summary" ? (
        <TimesheetsSummaryView summary={ws.summaryData} />
      ) : ws.activeTab === "review" ? (
        <TimesheetsListPanel
          timesheets={timesheets}
          actorId={ws.context?.user.id ?? null}
          isTrialTa={ws.isTrialTa}
          canManage={ws.canManage}
          canApprove={ws.canApprove}
          readOnly={ws.readOnly}
          submitting={ws.submitting}
          emptyMessage="No timesheets queued for review."
          onEditDraft={(ts) => {
            ws.requestIntent({ type: "edit", ts });
          }}
          onSubmitTimesheet={ws.handleSubmitExisting}
          onOpenReview={ws.setReviewTarget}
        />
      ) : (
        <div className="space-y-4">
          <TimesheetGridEditor
            draft={ws.draft}
            projects={ws.projects}
            milestones={ws.milestones}
            dirty={ws.dirty}
            readOnly={ws.readOnly}
            canManage={ws.canManage}
            submitting={ws.submitting}
            onUpdateDraft={ws.updateDraft}
            onResetDraft={() => {
              ws.requestIntent({ type: "reset" });
            }}
            onSaveDraft={ws.handleSaveDraft}
          />
          <TimesheetsListPanel
            timesheets={timesheets}
            actorId={ws.context?.user.id ?? null}
            isTrialTa={ws.isTrialTa}
            canManage={ws.canManage}
            canApprove={ws.canApprove}
            readOnly={ws.readOnly}
            submitting={ws.submitting}
            onEditDraft={(ts) => {
              ws.requestIntent({ type: "edit", ts });
            }}
            onSubmitTimesheet={ws.handleSubmitExisting}
            onOpenReview={ws.setReviewTarget}
          />
        </div>
      )}
    </ErpListWorkspaceShell>
  );
}
