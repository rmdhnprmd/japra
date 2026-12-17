"use client";

import type { ProjectStatus } from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { ErpCtaPillButton, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { formatIdr } from "@/lib/workspace/formatters";
import { CreateProjectModal } from "./CreateProjectModal";
import { DeliverableUploadModal } from "./DeliverableUploadModal";
import { IssueInvoiceModal } from "./IssueInvoiceModal";
import { ProjectBillingQueueTab } from "./ProjectBillingQueueTab";
import { ProjectDetailPanel } from "./ProjectDetailPanel";
import { ProjectModuleLockedNotice } from "./ProjectModuleLockedNotice";
import { ProjectProfitabilityTab } from "./ProjectProfitabilityTab";
import { ProjectsListTable } from "./ProjectsListTable";
import { ProjectsModuleSubNav } from "./ProjectsModuleSubNav";
import { useProjectsWorkspace } from "./useProjectsWorkspace";

const STATUS_OPTIONS: ProjectStatus[] = [
  "PROJECT_ACTIVE",
  "TIMESHEET_SUBMITTED",
  "MILESTONE_BILLED",
  "INVOICED",
  "CLOSED",
];

export function ProjectsWorkspace() {
  const searchParams = useSearchParams();
  const ws = useProjectsWorkspace(searchParams.get("project_id"));

  if (ws.context && !ws.addonEnabled) {
    return <ProjectModuleLockedNotice context={ws.context} title="Projects & Milestones" />;
  }

  const branches =
    ws.context?.organization.business_units.flatMap((bu) =>
      bu.branches.map((b) => ({ id: b.id, name: b.name })),
    ) ?? [];
  const defaultBranchId = ws.branchParam ?? ws.context?.user.branch?.id ?? branches[0]?.id ?? "";
  const lookups = ws.overview?.lookups ?? { customers: [], sales_orders: [], users: [] };
  const summary = ws.overview?.summary;

  return (
    <ErpListWorkspaceShell<"projects" | "profitability" | "billing">
      title="Projects & Milestones"
      description="Manage client projects, team allocations, deliverable proof uploads, milestone billing approvals, and accountant invoicing."
      subNav={<ProjectsModuleSubNav />}
      search={{
        id: "projects-search",
        name: "projects_search",
        ariaLabel: "Filter projects by code, name, or contract reference",
        placeholder: "Search project code, name, contract...",
        value: ws.search,
        onChange: ws.setSearch,
      }}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <ErpSelect
            aria-label="Filter project status"
            value={ws.statusFilter}
            onChange={(e) => ws.setStatusFilter(e.target.value)}
            className="w-44"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st.replaceAll("_", " ")}
              </option>
            ))}
          </ErpSelect>
          <ErpRefreshButton refreshing={ws.loading} onClick={() => void ws.reload()} />
          {ws.canManage && !ws.readOnly ? (
            <ErpCtaPillButton onClick={() => ws.setCreateOpen(true)}>
              <span>New Project</span>
            </ErpCtaPillButton>
          ) : null}
        </div>
      }
      tabs={{
        ariaLabel: "Projects sections",
        activeKey: ws.tab,
        onChange: ws.setTab,
        items: [
          { key: "projects", label: "Projects", count: ws.overview?.projects.length },
          { key: "profitability", label: "Profitabilitas Proyek (P&L)" },
          { key: "billing", label: "Billing & Invoice Queue", count: ws.billingQueue.length },
        ],
      }}
      feedback={ws.feedback}
      loading={ws.loading}
      loadingMessage="Loading projects workspace..."
      beforeContent={
        summary ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <ErpStatCard label="Active Projects" value={String(summary.active_projects + summary.timesheet_submitted_projects)} />
            <ErpStatCard label="Milestone Billed / Invoiced" value={String(summary.milestone_billed_projects + summary.invoiced_projects)} />
            <ErpStatCard label="Pending Billing Approvals" value={String(summary.pending_billing_requests)} />
            <ErpStatCard label="Total Contract Value" value={formatIdr(summary.total_contract_value)} />
          </div>
        ) : null
      }
      overlays={
        <>
          <CreateProjectModal
            open={ws.createOpen}
            onClose={() => ws.setCreateOpen(false)}
            lookups={lookups}
            branches={branches}
            defaultBranchId={defaultBranchId}
            showBranchSelect={ws.selectedScope === "ALL"}
            onCreated={async (id, code) => {
              ws.setSelectedProjectId(id);
              ws.feedback.setNotice(`Project ${code} created.`);
              await ws.reload();
            }}
          />
          <DeliverableUploadModal
            open={Boolean(ws.deliverableTarget)}
            projectId={ws.deliverableTarget?.projectId ?? ""}
            milestone={ws.deliverableTarget?.milestone ?? null}
            onClose={() => ws.setDeliverableTarget(null)}
            onUploaded={async (msg) => {
              ws.feedback.setNotice(msg);
              await ws.reload();
            }}
          />
          <IssueInvoiceModal
            key={ws.invoiceTarget?.milestone.id ?? "closed"}
            open={Boolean(ws.invoiceTarget)}
            projectId={ws.invoiceTarget?.projectId ?? ""}
            milestone={ws.invoiceTarget?.milestone ?? null}
            defaultCustomerId={ws.invoiceTarget?.customerId ?? null}
            customers={lookups.customers}
            onClose={() => ws.setInvoiceTarget(null)}
            onIssued={async (msg) => { ws.feedback.setNotice(msg); await ws.reload(); }}
          />
        </>
      }
    >
      {ws.tab === "profitability" ? (
        <ProjectProfitabilityTab
          projects={ws.overview?.projects ?? []}
          selectedProjectId={ws.selectedProjectId}
          profitability={ws.profitability}
          onSelectProject={(id) => void ws.selectProject(id, "profitability")}
          onRefresh={() => void ws.reload()}
        />
      ) : ws.tab === "billing" ? (
        <ProjectBillingQueueTab
          items={ws.billingQueue}
          actorId={ws.context?.user.id ?? null}
          isTrialTa={ws.isTrialTa}
          canDecideBilling={ws.canDecideBilling}
          canIssueInvoice={ws.canIssueInvoice}
          readOnly={ws.readOnly}
          submitting={ws.submitting}
          onSelectProject={(id) => void ws.selectProject(id)}
          onDecideBilling={ws.decideBilling}
          onOpenIssueInvoice={(item) =>
            ws.setInvoiceTarget({ projectId: item.project_id, milestone: item, customerId: item.customer_id })
          }
        />
      ) : (
        <div className="space-y-4">
          <ProjectsListTable
            projects={ws.overview?.projects ?? []}
            selectedProjectId={ws.selectedProjectId}
            onSelectProject={(id) => void ws.selectProject(id)}
          />
          {ws.detail ? (
            <ProjectDetailPanel
              detail={ws.detail}
              lookups={lookups}
              actorId={ws.context?.user.id ?? null}
              isTrialTa={ws.isTrialTa}
              canManage={ws.canManage}
              canDecideBilling={ws.canDecideBilling}
              canIssueInvoice={ws.canIssueInvoice}
              readOnly={ws.readOnly}
              submitting={ws.submitting}
              onUpsertMember={ws.upsertMember}
              onRemoveMember={ws.removeMember}
              onCreateMilestone={ws.createMilestone}
              onOpenDeliverable={(m) => ws.setDeliverableTarget({ projectId: ws.detail!.project.id, milestone: m })}
              onRequestBilling={ws.requestBilling}
              onDecideBilling={(m, d) => ws.decideBilling(ws.detail!.project.id, m, d)}
              onOpenIssueInvoice={(m) =>
                ws.setInvoiceTarget({
                  projectId: ws.detail!.project.id,
                  milestone: m,
                  customerId: ws.detail!.project.customer_id,
                })
              }
              onOpenProfitability={() => ws.setTab("profitability")}
              onCloseProject={async () => { await ws.closeSelectedProject(); }}
            />
          ) : null}
        </div>
      )}
    </ErpListWorkspaceShell>
  );
}
