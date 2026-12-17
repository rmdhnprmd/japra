"use client";

import type {
  ProjectBillingQueueItemDto,
  ProjectDetailResponse,
  ProjectMilestoneDto,
  ProjectProfitabilityResponse,
  ProjectsOverviewResponse,
} from "@japra/api-contract";
import { useCallback, useRef, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import {
  closeProject,
  createProjectMilestone,
  decideMilestoneBilling,
  fetchBillingQueue,
  fetchProjectDetail,
  fetchProjectProfitability,
  fetchProjects,
  removeProjectMember,
  requestMilestoneBilling,
  upsertProjectMember,
} from "@/lib/workspace/client/projectsClient";
import { hasAddonAccess } from "@/lib/workspace/ddnsNav";

export function useProjectsWorkspace(initialProjectId: string | null) {
  const { context, selectedScope, branchParam, feedback, submitting, executeMutation } =
    useErpWorkspaceBootstrap();
  const { setErrorMessage, setNotice, clearFeedback } = feedback;

  const [tab, setTab] = useState<"projects" | "profitability" | "billing">("projects");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [moduleLocked, setModuleLocked] = useState(false);
  const [overview, setOverview] = useState<ProjectsOverviewResponse | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(initialProjectId);
  const selectedProjectIdRef = useRef<string | null>(initialProjectId);
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [profitability, setProfitability] = useState<ProjectProfitabilityResponse | null>(null);
  const [billingQueue, setBillingQueue] = useState<ProjectBillingQueueItemDto[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [deliverableTarget, setDeliverableTarget] = useState<{
    projectId: string;
    milestone: ProjectMilestoneDto;
  } | null>(null);
  const [invoiceTarget, setInvoiceTarget] = useState<{
    projectId: string;
    milestone: ProjectMilestoneDto;
    customerId: string | null;
  } | null>(null);

  const addonEnabled = hasAddonAccess(context, selectedScope, "PROJECTS") && !moduleLocked;
  const readOnly = context?.tenant?.status === "SUSPENDED_READ_ONLY";
  const isTrialTa = Boolean(context?.user.is_tenant_admin && context?.tenant?.status === "TRIAL");
  const canManage = canOperationalMutate(context, "projects.manage");
  const canDecideBilling =
    !readOnly &&
    hasWorkspacePermission(context, "approvals.approve_level1", "approvals.approve_executive");
  const canIssueInvoice =
    canOperationalMutate(context, "sales.create_invoice") &&
    hasWorkspacePermission(context, "projects.view");

  const loadWorkspace = useCallback(
    async (isCurrent: () => boolean) => {
      if (!context) return;
      if (!hasAddonAccess(context, selectedScope, "PROJECTS")) {
        setOverview(null);
        setDetail(null);
        setBillingQueue([]);
        return;
      }
      setErrorMessage(null);
      const [ovRes, queueRes] = await Promise.all([
        fetchProjects({
          branch_id: branchParam,
          status: statusFilter || undefined,
          q: search.trim() || undefined,
        }),
        fetchBillingQueue(branchParam),
      ]);
      if (!isCurrent()) return;

      if (!ovRes.ok) {
        const errCode = (ovRes.data as { error?: string })?.error;
        if (ovRes.status === 403 && errCode === "MODULE_NOT_IN_PLAN") {
          setModuleLocked(true);
          return;
        }
        setErrorMessage((ovRes.data as { message?: string })?.message ?? "Failed to load projects.");
        return;
      }

      setModuleLocked(false);
      setOverview(ovRes.data);
      setBillingQueue(queueRes.ok ? queueRes.data.items : []);

      const currentSelected = selectedProjectIdRef.current;
      const targetId =
        (currentSelected && ovRes.data.projects.some((p) => p.id === currentSelected)
          ? currentSelected
          : ovRes.data.projects[0]?.id) ?? null;
      selectedProjectIdRef.current = targetId;
      setSelectedProjectId(targetId);

      if (targetId) {
        const [dRes, pnlRes] = await Promise.all([
          fetchProjectDetail(targetId),
          fetchProjectProfitability(targetId),
        ]);
        if (!isCurrent()) return;
        setDetail(dRes.ok ? dRes.data : null);
        setProfitability(pnlRes.ok ? pnlRes.data : (dRes.ok ? (dRes.data.profitability ?? null) : null));
      } else {
        setDetail(null);
        setProfitability(null);
      }
    },
    [branchParam, context, search, selectedScope, setErrorMessage, statusFilter],
  );

  const { loading, reload } = useErpAsyncLoad(loadWorkspace);

  const selectProject = useCallback(async (projectId: string, nextTab: "projects" | "profitability" = "projects") => {
    selectedProjectIdRef.current = projectId;
    setSelectedProjectId(projectId);
    setTab(nextTab);
    const [res, pnlRes] = await Promise.all([
      fetchProjectDetail(projectId),
      fetchProjectProfitability(projectId),
    ]);
    if (res.ok) setDetail(res.data);
    if (pnlRes.ok) setProfitability(pnlRes.data);
  }, []);

  const runAction = useCallback(
    async <T>(action: () => Promise<import("@/lib/apiClient").ApiResponse<T>>, okMsg: string) => {
      let succeeded = false;
      await executeMutation(action, {
        errorFallback: "Action failed.",
        onSuccess: async () => {
          succeeded = true;
          setNotice(okMsg);
          await reload();
        },
      });
      return succeeded;
    },
    [executeMutation, reload, setNotice],
  );

  const closeSelectedProject = () =>
    selectedProjectId
      ? runAction(() => closeProject(selectedProjectId), "Project closed.")
      : Promise.resolve(false);
  const upsertMember = (payload: {
    user_id: string;
    role_label: string;
    hourly_billing_rate: number | null;
    cost_rate_per_hour: number | null;
  }) =>
    selectedProjectId
      ? runAction(() => upsertProjectMember(selectedProjectId, payload), "Project team updated.")
      : Promise.resolve(false);
  const removeMember = async (memberId: string) => {
    if (selectedProjectId) await runAction(() => removeProjectMember(selectedProjectId, memberId), "Member removed.");
  };
  const createMilestone = (payload: {
    title: string;
    billing_amount: number;
    due_date?: string;
    progress_pct?: number;
  }) =>
    selectedProjectId
      ? runAction(() => createProjectMilestone(selectedProjectId, payload), "Milestone added.")
      : Promise.resolve(false);
  const requestBilling = async (m: ProjectMilestoneDto) => {
    if (selectedProjectId) {
      await runAction(
        () => requestMilestoneBilling(selectedProjectId, m.id, { billing_amount: m.billing_amount }),
        `Billing approval submitted for ${m.milestone_code}.`,
      );
    }
  };
  const decideBilling = async (
    projectId: string,
    m: ProjectMilestoneDto,
    decision: "APPROVE" | "REQUEST_REVISION" | "REJECT",
  ) => {
    await runAction(
      () => decideMilestoneBilling(projectId, m.id, { decision }),
      `Billing decision (${decision}) recorded for ${m.milestone_code}.`,
    );
  };

  return {
    context, selectedScope, branchParam, feedback, clearFeedback, submitting, loading, reload,
    addonEnabled, readOnly, isTrialTa, canManage, canDecideBilling, canIssueInvoice, tab, setTab,
    search, setSearch, statusFilter, setStatusFilter, overview, selectedProjectId, setSelectedProjectId,
    detail, profitability, billingQueue, createOpen, setCreateOpen, deliverableTarget, setDeliverableTarget,
    invoiceTarget, setInvoiceTarget, selectProject, closeSelectedProject, upsertMember, removeMember,
    createMilestone, requestBilling, decideBilling,
  };
}
