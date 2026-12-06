"use client";

import type {
  ProjectMilestoneDto,
  ProjectSummaryDto,
  ProjectTimesheetDto,
  ProjectTimesheetsResponse,
  ProjectTimesheetsSummaryResponse,
} from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate, hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { fetchProjectDetail, fetchProjects } from "@/lib/workspace/client/projectsClient";
import {
  createProjectTimesheet,
  fetchProjectTimesheets,
  fetchTimesheetsSummary,
  submitProjectTimesheet,
  updateProjectTimesheet,
} from "@/lib/workspace/client/projectTimesheetsClient";
import { hasAddonAccess } from "@/lib/workspace/ddnsNav";
import {
  buildBlankTimesheetDraft,
  type DraftTimesheetFormState,
  mapTimesheetToDraft,
  type PendingLeaveIntent,
  type TimesheetTab,
} from "./timesheetsDraftUtils";

export function useTimesheetsWorkspace(initialProjectId: string | null) {
  const router = useRouter();
  const { context, selectedScope, branchParam, feedback, submitting, executeMutation } =
    useErpWorkspaceBootstrap();
  const { setErrorMessage, setNotice } = feedback;

  const [selectedTab, setSelectedTab] = useState<TimesheetTab | null>(null);
  const [moduleLocked, setModuleLocked] = useState(false);
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [milestones, setMilestones] = useState<ProjectMilestoneDto[]>([]);
  const [timesheetsData, setTimesheetsData] = useState<ProjectTimesheetsResponse | null>(null);
  const [summaryData, setSummaryData] = useState<ProjectTimesheetsSummaryResponse | null>(null);
  const [draft, setDraft] = useState<DraftTimesheetFormState>(() => buildBlankTimesheetDraft(initialProjectId ?? ""));
  const [dirty, setDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<PendingLeaveIntent | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ProjectTimesheetDto | null>(null);
  const loadedProjectIdRef = useRef<string>(initialProjectId ?? "");

  const addonEnabled = hasAddonAccess(context, selectedScope, "PROJECTS") && !moduleLocked;
  const readOnly = context?.tenant?.status === "SUSPENDED_READ_ONLY";
  const isTrialTa = Boolean(context?.user.is_tenant_admin && context?.tenant?.status === "TRIAL");
  const canManage = canOperationalMutate(context, "projects.manage");
  const canApprove =
    !readOnly && hasWorkspacePermission(context, "approvals.approve_level1", "approvals.approve_executive");
  const activeTab: TimesheetTab = selectedTab ?? (canManage ? "entry" : canApprove ? "review" : "summary");

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const loadWorkspace = useCallback(
    async (isCurrent: () => boolean) => {
      if (!context || !hasAddonAccess(context, selectedScope, "PROJECTS")) return;
      setErrorMessage(null);
      const [projRes, tsRes, sumRes] = await Promise.all([
        fetchProjects({ branch_id: branchParam }),
        fetchProjectTimesheets({ branch_id: branchParam }),
        fetchTimesheetsSummary({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (!tsRes.ok) {
        if (tsRes.status === 403 && (tsRes.data as { error?: string })?.error === "MODULE_NOT_IN_PLAN") {
          setModuleLocked(true);
          return;
        }
        setErrorMessage((tsRes.data as { message?: string })?.message ?? "Failed to load timesheets.");
        return;
      }
      setModuleLocked(false);
      const projList = projRes.ok ? projRes.data.projects : [];
      setProjects(projList);
      setTimesheetsData(tsRes.data);
      setSummaryData(sumRes.ok ? sumRes.data : null);
      const activeProjId = loadedProjectIdRef.current || projList.find((p) => p.status !== "CLOSED")?.id || "";
      if (activeProjId) {
        loadedProjectIdRef.current = activeProjId;
        setDraft((prev) => (prev.projectId ? prev : { ...prev, projectId: activeProjId }));
        const dRes = await fetchProjectDetail(activeProjId);
        if (isCurrent() && dRes.ok) setMilestones(dRes.data.milestones);
      }
    },
    [branchParam, context, selectedScope, setErrorMessage],
  );

  const { loading, reload } = useErpAsyncLoad(loadWorkspace);

  const updateDraft = useCallback((updater: (prev: DraftTimesheetFormState) => DraftTimesheetFormState) => {
    setDraft((prev) => {
      const next = updater(prev);
      if (next.projectId && next.projectId !== prev.projectId) {
        loadedProjectIdRef.current = next.projectId;
        void fetchProjectDetail(next.projectId).then((r) => {
          if (r.ok) setMilestones(r.data.milestones);
        });
      }
      return next;
    });
    setDirty(true);
  }, []);

  const applyEditDraft = useCallback((ts: ProjectTimesheetDto) => {
    setDraft(mapTimesheetToDraft(ts));
    setDirty(false);
    setSelectedTab("entry");
  }, []);

  const requestIntent = useCallback(
    (intent: PendingLeaveIntent): boolean => {
      if (dirty) {
        setPendingLeave(intent);
        return false;
      }
      if (intent.type === "tab") setSelectedTab(intent.tab);
      else if (intent.type === "edit") applyEditDraft(intent.ts);
      else if (intent.type === "reset") setDraft(buildBlankTimesheetDraft(projects[0]?.id ?? ""));
      return true;
    },
    [applyEditDraft, dirty, projects],
  );

  const confirmDiscardLeave = useCallback(() => {
    const intent = pendingLeave;
    setPendingLeave(null);
    setDirty(false);
    if (!intent) return;
    if (intent.type === "tab") setSelectedTab(intent.tab);
    else if (intent.type === "route") router.push(intent.href);
    else if (intent.type === "edit") applyEditDraft(intent.ts);
    else if (intent.type === "reset") setDraft(buildBlankTimesheetDraft(projects[0]?.id ?? ""));
  }, [applyEditDraft, pendingLeave, projects, router]);

  async function handleSaveDraft(andSubmit: boolean) {
    if (!draft.projectId) {
      setErrorMessage("Select a project before saving your timesheet.");
      return;
    }
    if (draft.entries.some((e) => !e.task_title.trim() || !e.activity_notes.trim() || Number(e.hours) <= 0)) {
      setErrorMessage("Every row requires a task title, mandatory activity notes, and positive hours.");
      return;
    }
    await executeMutation(
      async () => {
        const res = draft.editingId
          ? await updateProjectTimesheet(draft.editingId, {
              period_start: draft.periodStart, period_end: draft.periodEnd,
              notes: draft.notes.trim() || undefined, entries: draft.entries,
            })
          : await createProjectTimesheet({
              project_id: draft.projectId, period_start: draft.periodStart, period_end: draft.periodEnd,
              notes: draft.notes.trim() || undefined, entries: draft.entries,
            });
        return !res.ok || !andSubmit ? res : submitProjectTimesheet(res.data.timesheet.id);
      },
      {
        errorFallback: "Failed to save timesheet.",
        onSuccess: async () => {
          setDirty(false);
          setDraft(buildBlankTimesheetDraft(draft.projectId));
          setNotice(andSubmit ? "Timesheet saved & submitted for approval." : "Draft timesheet saved.");
          await reload();
        },
      },
    );
  }

  async function handleSubmitExisting(ts: ProjectTimesheetDto) {
    await executeMutation(() => submitProjectTimesheet(ts.id), {
      errorFallback: "Failed to submit timesheet.",
      onSuccess: async () => {
        setNotice(`Timesheet ${ts.timesheet_number} submitted for manager approval.`);
        await reload();
      },
    });
  }

  return {
    context, feedback, submitting, loading, reload, addonEnabled, readOnly, isTrialTa,
    canManage, canApprove, activeTab, projects, milestones, timesheetsData, summaryData,
    draft, dirty, pendingLeave, setPendingLeave, reviewTarget, setReviewTarget,
    updateDraft, requestIntent, confirmDiscardLeave, handleSaveDraft, handleSubmitExisting,
  };
}
